import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { Mock, TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { sidePlugin } from './side.ts'
import type {
  ConvertOptions,
  DownloadTask,
  FilePipelineSideHost,
} from './side.ts'
import type { TransferFile } from './transfer.ts'
import type { FilePipelinePageHost } from './page.ts'

interface TestGlobals {
  __$$R$$__: (name: string) => unknown
  fs: { removeFile(path: string): Promise<void> }
}

const globals = globalThis as unknown as TestGlobals

globals.__$$R$$__ = (name: string) =>
  name === '@zos/timer' ? { setTimeout, clearTimeout } : {}
const { pagePlugin } = await import('./page.ts')

type MockTransferFile = EventEmitter &
  TransferFile & {
    params: Record<string, unknown>
    filePath: string
    readyState: string
    cancel(): void
  }

function file(
  params: Record<string, unknown>,
  filePath: string,
  readyState = 'transferring',
): MockTransferFile {
  const emitter = Object.assign(new EventEmitter(), {
    params,
    filePath,
    readyState,
    errMsg: undefined as string | undefined,
    cancel(this: MockTransferFile) {
      this.readyState = 'canceled'
      this.emit('change', { data: { readyState: this.readyState } })
    },
  }) as MockTransferFile
  return emitter
}

interface MockDownloadTask extends DownloadTask {
  url: string
  options: { filePath: string; timeout: number }
  cancel: Mock<() => void>
  succeed(): void
}

type RpcHandler = (
  req: { method?: string; params?: Record<string, unknown> },
  reply: (error: Error | null, value?: boolean) => void,
) => unknown

function setup(t: TestContext) {
  const handlers = new Map<string, RpcHandler>(),
    listeners = new Set<(file: TransferFile) => void>(),
    downloads: MockDownloadTask[] = [],
    sends: MockTransferFile[] = [],
    conversions: ConvertOptions[] = [],
    removed: string[] = []
  const rpc = {
    registerRequestMethod(method: string, fn: RpcHandler) {
      assert.ok(!handlers.has(method))
      handlers.set(method, fn)
      return () => handlers.delete(method)
    },
    request(data: unknown) {
      const req = data as { method: string; params?: Record<string, unknown> }
      return new Promise((resolve, reject) =>
        handlers.get(req.method)!(req, (error, value) =>
          error ? reject(error) : resolve(value),
        ),
      )
    },
  }
  const inbox = {
    onFile(fn: (file: TransferFile) => void) {
      listeners.add(fn)
    },
    offFile(fn: (file: TransferFile) => void) {
      listeners.delete(fn)
    },
  }
  globals.fs = {
    async removeFile(path: string) {
      removed.push(path)
    },
  }
  const host: FilePipelineSideHost = {
    messaging: rpc,
    error: assert.fail,
    download(url, options) {
      const task: MockDownloadTask = {
        url,
        options,
        cancel: t.mock.fn<() => void>(),
        succeed() {
          this.onSuccess?.({
            statusCode: 200,
            filePath: 'data://download/' + options.filePath,
          })
        },
      }
      downloads.push(task)
      return task
    },
    async convert(options) {
      conversions.push(options)
      return options
    },
    sendFile(path, params) {
      const task = file(params, path)
      sends.push(task)
      return task
    },
  }
  const side = sidePlugin()
  side.onInit.call(host)
  function page() {
    const p: FilePipelinePageHost & ReturnType<typeof pagePlugin> =
      Object.assign(
        {
          _fileTransferLib: inbox,
          messaging: rpc,
          request: rpc.request,
          error: assert.fail,
        },
        pagePlugin(),
      )
    p.onInit()
    return p
  }
  const p = page()
  t.after(async () => {
    p.onDestroy()
    side.onDestroy.call(host)
    await flush()
  })
  return {
    host,
    side,
    p,
    page,
    downloads,
    conversions,
    sends,
    removed,
    listeners,
    handlers,
    deliver(task: TransferFile) {
      for (const cb of listeners) cb(task)
    },
  }
}

test('parallel raw and PNG downloads resolve only on their own watch receipt, in either order', async (t) => {
  const e = setup(t)
  const a = e.p.downloadFile('https://example.org/photo.png', {
    convertImage: true,
  })
  const b = e.p.downloadFile('https://example.org/photo.png')
  assert.notEqual(
    e.downloads[0]?.options.filePath,
    e.downloads[1]?.options.filePath,
  )
  for (const task of e.downloads) task.succeed()
  await flush()
  assert.equal(e.conversions.length, 1)
  const converted = e.sends.find(
    (s) => s.filePath === e.conversions[0]?.targetFilePath,
  )
  const raw = e.sends.find((s) => s !== converted)
  assert.ok(converted)
  assert.ok(raw)
  const wrong = file({ type: 'other' }, '/other')
  e.deliver(wrong)
  assert.equal(wrong.listenerCount('change'), 0)
  const rx = file(raw.params, 'data://download/raw')
  e.deliver(rx)
  // Phone completion is not a watch file path.
  raw.emit('change', { data: { readyState: 'transferred' } })
  let settled = false
  b.then(() => {
    settled = true
  })
  await flush()
  assert.equal(settled, false)
  rx.emit('change', { data: { readyState: 'transferred' } })
  assert.equal(await b, rx.filePath)
  const done = file(converted.params, 'data://download/img', 'transferred')
  e.deliver(done)
  assert.equal(await a, done.filePath)
  converted.emit('change', { data: { readyState: 'transferred' } })
  await flush()
  assert.equal(
    done.listenerCount('change') +
      rx.listenerCount('change') +
      converted.listenerCount('change'),
    0,
  )
  assert.equal(e.listeners.size, 0)
  assert.deepEqual(
    new Set(e.removed),
    new Set([e.conversions[0]?.filePath, converted.filePath, raw.filePath]),
  )
  assert.equal(e.downloads[0]?.onSuccess, undefined)
})

test('bad arguments, HTTP errors and conversion errors do not start a transfer', async (t) => {
  const e = setup(t)
  await assert.rejects(e.p.downloadFile('file:///a'), /HTTP/)
  await assert.rejects(
    e.p.downloadFile('https://example.org', { timeout: 0 }),
    /timeout/,
  )
  assert.equal(e.downloads.length, 0)
  const http = e.p.downloadFile('https://example.org/a')
  e.downloads[0]?.onSuccess?.({ statusCode: 404 })
  await assert.rejects(http, /404/)
  const descriptor = { error: 'broken PNG' }
  e.host.convert = async () => {
    throw new Error(descriptor.error)
  }
  const png = e.p.downloadFile('https://example.org/a', { convertImage: true })
  e.downloads[1]?.succeed()
  await assert.rejects(png, /broken PNG/)
  assert.equal(e.sends.length, 0)
  assert.equal(e.listeners.size, 0)
})

test('page timeout cancels a download; destruction during conversion discards late output', async (t) => {
  const e = setup(t)
  const stalled = e.p.downloadFile('https://example.org/a', { timeout: 10 })
  await assert.rejects(stalled, /timed out/)
  assert.equal(e.downloads[0]?.cancel.mock.callCount(), 1)
  let complete: (() => void) | undefined
  e.host.convert = (options) =>
    new Promise((resolve) => {
      complete = () => resolve(options)
    })
  const png = e.p.downloadFile('https://example.org/a', { convertImage: true })
  e.downloads[1]?.succeed()
  await flush()
  e.p.onDestroy()
  assert.equal(e.listeners.size, 0)
  await assert.rejects(png, /destroyed/)
  complete!()
  await flush()
  assert.equal(e.sends.length, 0)
  assert.equal(e.removed.length, 3)
})

test('multiple services share handlers and last teardown cancels an active transfer', async (t) => {
  const e = setup(t),
    second = sidePlugin(),
    host = { ...e.host }
  second.onInit.call(host)
  e.side.onDestroy.call(e.host)
  const p = e.p.downloadFile('https://example.org/a')
  e.downloads[0]?.succeed()
  await flush()
  const [tx] = e.sends
  assert.ok(tx)
  const rx = file(tx.params, '')
  e.deliver(rx)
  second.onDestroy.call(host)
  await assert.rejects(p, /destroyed/)
  assert.equal(e.handlers.size, 0)
  assert.equal(tx.readyState, 'canceled')
  assert.equal(rx.listenerCount('change'), 0)
})

test('uses the native result paths and propagates watch-side transfer failure', async (t) => {
  const e = setup(t)
  const source = 'data://download/temporary.png'
  const target = 'data://download/native-output.png'
  e.host.convert = async ({ filePath }) => {
    assert.equal(filePath, source)
    return { targetFilePath: target }
  }
  const result = e.p.downloadFile('https://example.org/logo', {
    convertImage: true,
  })
  e.downloads[0]?.onSuccess?.({ statusCode: 200, tempFilePath: source })
  await flush()
  const [tx] = e.sends
  assert.ok(tx)
  assert.equal(tx.filePath, target)
  const rx = file(tx.params, '')
  e.deliver(rx)
  rx.errMsg = 'watch storage full'
  rx.emit('change', { data: { readyState: 'error' } })
  await assert.rejects(result, /watch storage full/)
  await flush()
  assert.equal(tx.readyState, 'canceled')
  assert.equal(rx.listenerCount('change'), 0)
  assert.deepEqual(new Set(e.removed), new Set([source, target]))
})
