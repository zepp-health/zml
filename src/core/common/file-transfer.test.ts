import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { getFileTransfer } from './file-transfer.ts'

type NativeInbox = EventEmitter & { getNextFile(): unknown }

interface TestGlobals {
  messaging?: Record<string, unknown>
  transferFile?: { inbox: NativeInbox }
  sideService?: { launchReasons: Record<string, boolean> }
}

interface SideFileTransferHost {
  onReceivedFile?: (file: unknown) => void
  onInit(): void
  onDestroy(): void
}

interface AppFileTransferHost {
  globalData: Record<string, unknown>
  onCreate(): void
  onDestroy(): void
}

const testGlobal = globalThis as unknown as TestGlobals

function makeInbox(getNextFile: () => unknown): NativeInbox {
  const inbox = new EventEmitter() as NativeInbox
  inbox.getNextFile = getNextFile
  return inbox
}

test('closing one page preserves app and native inbox listeners', (t) => {
  const queue: unknown[] = []
  const inbox = makeInbox(() => queue.shift())
  const transfer = getFileTransfer({ inbox })
  const app = t.mock.fn()
  const page = t.mock.fn()
  const other = t.mock.fn()
  inbox.on('newfile', other)
  transfer.init()
  transfer.init()
  transfer.onFile(app).onFile(page)
  queue.push('file')
  inbox.emit('newfile')
  transfer.offFile(page)
  queue.push('file')
  inbox.emit('newfile')
  transfer.offFile()
  queue.push('file')
  inbox.emit('newfile')
  assert.equal(page.mock.callCount(), 1)
  assert.equal(app.mock.callCount(), 2)
  assert.deepEqual(queue, ['file'])
  assert.equal(other.mock.callCount(), 3)
})

test('only the last transfer owner detaches the native listener', (t) => {
  const queue: unknown[] = ['file']
  const inbox = makeInbox(() => queue.shift())
  const transfer = getFileTransfer({ inbox })
  const first = t.mock.fn()
  const second = t.mock.fn()
  const releaseFirst = transfer.acquire(first)
  const releaseSecond = transfer.acquire(second)
  releaseFirst()
  releaseFirst()
  inbox.emit('newfile')
  assert.equal(first.mock.callCount(), 0)
  assert.equal(second.mock.callCount(), 1)
  releaseSecond()
  assert.equal(inbox.listenerCount('newfile'), 0)
})

test('unobserved files stay in the native FIFO until a live receiver is ready', async () => {
  const queue: unknown[] = ['cold']
  const inbox = makeInbox(() => queue.shift())
  const transfer = getFileTransfer({ inbox })
  const release = transfer.acquire()
  queue.push('before page')
  inbox.emit('newfile')
  assert.deepEqual(queue, ['cold', 'before page'])
  const seen: unknown[] = []
  const stale = () => assert.fail('destroyed receiver')
  transfer.onFile(stale).offFile(stale)
  transfer.onFile((file) => seen.push(file))
  await Promise.resolve()
  assert.deepEqual(seen, ['cold', 'before page'])
  inbox.emit('newfile')
  assert.deepEqual(seen, ['cold', 'before page'])
  release()
})

test('cold-start delivery keeps third-party native listeners independent', async () => {
  const queue: unknown[] = ['cold']
  const inbox = makeInbox(() => queue.shift())
  let external = 0
  inbox.on('file', () => external++)
  testGlobal.messaging = {}
  testGlobal.transferFile = { inbox }
  testGlobal.sideService = { launchReasons: { fileTransfer: true } }
  try {
    const { fileTransferPlugin } =
      await import('../side/file-transfer/file-transfer-plugin.ts')
    const seen: unknown[] = []
    const a = fileTransferPlugin() as unknown as SideFileTransferHost
    const b = fileTransferPlugin() as unknown as SideFileTransferHost
    b.onReceivedFile = (file: unknown) => seen.push(file)
    a.onInit()
    b.onInit()
    try {
      await Promise.resolve()
      assert.deepEqual(seen, ['cold'])
      assert.equal(external, 0)
    } finally {
      b.onDestroy()
      a.onDestroy()
    }
  } finally {
    delete testGlobal.messaging
    delete testGlobal.transferFile
    delete testGlobal.sideService
  }
})

test('sendFile preserves the native task and a receive-only runtime reports unavailable sends', () => {
  const expected = {}
  const args: unknown[][] = []
  const transfer = getFileTransfer({
    inbox: {} as NativeInbox,
    outbox: {
      enqueueFile(...values: unknown[]) {
        args.push(values)
        return expected
      },
    },
  })
  assert.equal(transfer.sendFile('data://photo', { id: 2 }), expected)
  assert.deepEqual(args, [['data://photo', { id: 2 }]])
  assert.throws(
    () =>
      getFileTransfer({ inbox: {} as NativeInbox }).sendFile('data://photo'),
    /not available/,
  )
})

test('only the last App using a globalData bag removes its file-transfer capability', async () => {
  const { appPlugin } = await import('../device/file-transfer/app-plugin.ts')
  const globalData: Record<string, unknown> = {}
  const a = Object.assign(appPlugin(), {
    globalData,
  }) as unknown as AppFileTransferHost
  const b = Object.assign(appPlugin(), {
    globalData,
  }) as unknown as AppFileTransferHost
  a.onCreate()
  b.onCreate()
  a.onDestroy()
  assert.ok(globalData['fileTransferLib'])
  b.onDestroy()
  assert.equal(globalData['fileTransferLib'], undefined)
})
