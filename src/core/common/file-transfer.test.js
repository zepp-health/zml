import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { getFileTransfer } from './file-transfer.js'

test('closing one page preserves app and native inbox listeners', (t) => {
  const inbox = new EventEmitter()
  const queue = []
  inbox.getNextFile = () => queue.shift()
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
  const inbox = new EventEmitter()
  const queue = ['file']
  inbox.getNextFile = () => queue.shift()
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
  const inbox = new EventEmitter()
  const queue = ['cold']
  inbox.getNextFile = () => queue.shift()
  const transfer = getFileTransfer({ inbox })
  const release = transfer.acquire()
  queue.push('before page')
  inbox.emit('newfile')
  assert.deepEqual(queue, ['cold', 'before page'])
  const seen = []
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
  const inbox = new EventEmitter()
  const queue = ['cold']
  inbox.getNextFile = () => queue.shift()
  let external = 0
  inbox.on('file', () => external++)
  globalThis.messaging = {}
  globalThis.transferFile = { inbox }
  globalThis.sideService = { launchReasons: { fileTransfer: true } }
  try {
    const { fileTransferPlugin } = await import(
      '../side/file-transfer/file-transfer-plugin.js'
    )
    const seen = []
    const a = fileTransferPlugin()
    const b = fileTransferPlugin()
    b.onReceivedFile = (file) => seen.push(file)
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
    delete globalThis.messaging
    delete globalThis.transferFile
    delete globalThis.sideService
  }
})

test('sendFile preserves the native task and a receive-only runtime reports unavailable sends', () => {
  const expected = {}
  const args = []
  const transfer = getFileTransfer({
    outbox: {
      enqueueFile(...values) {
        args.push(values)
        return expected
      },
    },
  })
  assert.equal(transfer.sendFile('data://photo', { id: 2 }), expected)
  assert.deepEqual(args, [['data://photo', { id: 2 }]])
  assert.throws(
    () => getFileTransfer({ inbox: {} }).sendFile('data://photo'),
    /not available/,
  )
})

test('only the last App using a globalData bag removes its file-transfer capability', async () => {
  const { appPlugin } = await import('../device/file-transfer/app-plugin.js')
  const globalData = {}
  const a = Object.assign(appPlugin(), { globalData })
  const b = Object.assign(appPlugin(), { globalData })
  a.onCreate()
  b.onCreate()
  a.onDestroy()
  assert.ok(globalData.fileTransferLib)
  b.onDestroy()
  assert.equal(globalData.fileTransferLib, undefined)
})
