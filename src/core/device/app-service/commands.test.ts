import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventBus } from '../../../shared/event.ts'
import type { CommandInfo } from './BgService.ts'
import type { PermissionResult } from '../permission/permission.ts'

interface NativeCommandOptions {
  file: string
  param?: string
  complete_func: (info?: CommandInfo) => void
}

interface NativeAppServiceMock {
  getAllAppServices: () => string[]
  start?: (opts: NativeCommandOptions) => unknown
  stop?: (opts: NativeCommandOptions) => unknown
}

interface PermissionRequestOptions {
  permissions: unknown
  callback: (result: number[]) => void
}

interface NativeAppMock {
  queryPermission?: (opts: { permissions: unknown }) => unknown
  requestPermission?: (opts: PermissionRequestOptions) => unknown
}

interface TestGlobals {
  __$$R$$__: (name: string) => unknown
  getApp: () => unknown
  __$$module$$__: { id: number }
}

const globals = globalThis as unknown as TestGlobals

const native: NativeAppServiceMock = { getAllAppServices: () => [] }
const app: NativeAppMock = {}
const modules: Record<string, unknown> = {
  '@zos/app': {
    queryPermission: (opts: { permissions: unknown }) =>
      app.queryPermission?.(opts),
    requestPermission: (opts: PermissionRequestOptions) =>
      app.requestPermission?.(opts),
  },
  '@zos/app-service': native,
  '@zos/utils': {
    EventBus,
    qs: {
      parse: (text: string) => Object.fromEntries(new URLSearchParams(text)),
    },
  },
  '@zos/interaction': { showToast() {} },
}
globals.__$$R$$__ = (name: string) => modules[name]
const { BgServiceMgr } = await import('./BgService.ts')
const { Permission } = await import('../permission/permission.ts')

test('all requested permissions must be granted, including after a native prompt', () => {
  const permissions = ['a', 'b']
  app.queryPermission = () => [2, 0]
  app.requestPermission = ({ callback }) => callback([2, 0])
  let reply: PermissionResult | undefined
  Permission.request(permissions, (result) => (reply = result))
  assert.ok(reply?.error)
  app.requestPermission = ({ callback }) => callback([2, 2])
  Permission.request(permissions, (result) => (reply = result))
  assert.equal(reply?.code, 2)
  app.queryPermission = () => [2]
  Permission.request(permissions, (result) => (reply = result))
  assert.ok(reply?.error)
})

test('native command failures settle once, and released handles cannot start or stop services', () => {
  const manager = new BgServiceMgr()
  const service = manager.instance('service')
  let complete: ((info: CommandInfo) => void) | undefined
  let starts = 0
  app.queryPermission = () => [2]
  native.start = (opts) => {
    complete = opts.complete_func
    starts++
    return 4
  }
  const results: CommandInfo[] = []
  service.start({}, (info) => results.push(info))
  complete?.({ result: true })
  assert.equal(results.length, 1)
  assert.ok(results[0]?.error)
  native.getAllAppServices = () => ['service']
  let stops = 0
  native.stop = () => {
    stops++
    return 0
  }
  manager.stopAll()
  service.stop({}, (info) => results.push(info))
  service.start({}, (info) => results.push(info))
  assert.equal(stops, 1)
  assert.equal(starts, 1)
  assert.ok(results[1]?.error && results[2]?.error)
})

test('page and service bundles load before App and release only their own module subscriptions', async () => {
  globals.getApp = () => undefined
  const { BgService: pages, pagePlugin } = await import('./page-plugin.ts')
  const { BgService: services, appServicePlugin } = await import(
    './service-plugin.ts'
  )
  assert.throws(
    () => pages.instance('sync'),
    /Missing ZML App module "BgService"/,
  )
  const manager = new BgServiceMgr()
  globals.getApp = () => ({ $m: { BgService: manager } })
  const seen: string[] = []
  globals.__$$module$$__ = { id: 0 }
  function attach<T>(id: number, action: () => T): T {
    globals.__$$module$$__.id = id
    return action()
  }
  const first = attach(1, () => {
    pages.instance('sync').onMessage = (v: unknown) => seen.push('page1:' + v)
    return pagePlugin()
  })
  const second = attach(2, () => {
    pages.instance('other').onMessage = (v: unknown) => seen.push('page2:' + v)
    return pagePlugin()
  })
  const serviceA = attach(3, () => {
    const hooks = appServicePlugin()
    hooks.onInit('_u=sync&_s=m&_a=start')
    services.onMessage = (v: unknown) => seen.push('A:' + v)
    return hooks
  })
  const serviceB = attach(4, () => {
    const hooks = appServicePlugin({}, 'other')
    hooks.onInit()
    services.onMessage = (v: unknown) => seen.push('B:' + v)
    return hooks
  })
  attach(3, () => services.postMessage('before'))
  attach(1, () => pages.instance('sync').postMessage('before'))
  first.onDestroy()
  serviceA.onDestroy()
  attach(4, () => services.postMessage('after'))
  attach(2, () => pages.instance('other').postMessage('after'))
  assert.deepEqual(seen, ['page1:before', 'A:before', 'page2:after', 'B:after'])
  second.onDestroy()
  serviceB.onDestroy()
  assert.equal(manager._pages.size, 0)
})

test('immediate permission outcomes and a delayed duplicate callback settle only once', () => {
  for (const status of [1, 2]) {
    let later: ((result: number[]) => void) | undefined
    app.queryPermission = () => [0]
    app.requestPermission = ({ callback }) => {
      later = callback
      return status
    }
    const results: PermissionResult[] = []
    Permission.request(['device:os.bg_service'], (r) => results.push(r))
    assert.equal(results.length, 1)
    assert.equal(Boolean(results[0]?.error), status === 1)
    later?.([2])
    assert.equal(results.length, 1)
  }
})

test('authorized commands use the native file field and select start or event after authorization', () => {
  const service = new BgServiceMgr().instance('app-service/A')
  const commands: NativeCommandOptions[] = []
  let granted = false
  let running = false
  native.getAllAppServices = () => {
    assert.ok(granted, 'protected list accessed before authorization')
    return running ? [service.url] : []
  }
  app.queryPermission = () => [granted ? 2 : 0]
  app.requestPermission = () => {
    granted = true
    return 2
  }
  native.start = native.stop = (opts) => {
    commands.push(opts)
    assert.equal(opts.file, service.url)
    opts.complete_func({ file: opts.file, result: true })
    return 0
  }
  const responses: CommandInfo[] = []
  service.start({ x: '1' }, (r) => responses.push(r))
  running = true
  service.postEvent({ x: '2', _u: 'other', _a: 'stop' }, (r) =>
    responses.push(r),
  )
  service.stop({}, (r) => responses.push(r))
  assert.equal(responses.length, 3)
  assert.ok(responses.every((r) => r.result))
  const query = new URLSearchParams(commands[1]?.param)
  assert.deepEqual(query.getAll('_u'), [service.url])
  assert.deepEqual(query.getAll('_a'), ['running'])
  assert.equal(query.get('x'), '2')
  assert.equal(commands[2]?.param, undefined)
})

test('stop while permission is pending cancels the start and ignores late approval', () => {
  let answer: ((result: number[]) => void) | undefined
  const service = new BgServiceMgr().instance('sync')
  app.queryPermission = () => [0]
  app.requestPermission = ({ callback }) => {
    answer = callback
    return 0
  }
  native.getAllAppServices = () => []
  let starts = 0
  native.start = () => {
    starts++
    return 0
  }
  const replies: CommandInfo[] = []
  service.start({}, (r) => replies.push(r))
  service.stop()
  answer?.([2])
  assert.equal(starts, 0)
  assert.equal(replies.length, 1)
  assert.ok(replies[0]?.error)
})

test('one permission prompt serves multiple pages, and only a live owner can start a service', () => {
  const root = new BgServiceMgr()
  const first = root.createPage(1)
  const second = root.createPage(2)
  const prompts: Array<(result: number[]) => void> = []
  const starts: unknown[] = []
  const replies: Array<string | undefined> = []
  app.queryPermission = () => [0]
  app.requestPermission = ({ callback }) => {
    prompts.push(callback)
    return 0
  }
  native.getAllAppServices = () => []
  native.start = (opts) => {
    starts.push(opts.file)
    opts.complete_func({ file: opts.file, result: true })
    return 0
  }
  first.instance('A').start({}, (r) => replies.push(r.file))
  second.instance('B').start({}, (r) => replies.push(r.file))
  assert.equal(prompts.length, 1)
  root.releasePage(first)
  prompts[0]?.([2])
  prompts[0]?.([2])
  assert.deepEqual(starts, ['B'])
  assert.deepEqual(replies, ['B'])
  second.instance('B').start()
  root.releasePage(second)
  const third = root.createPage(3)
  third.instance('C').start()
  assert.equal(prompts.length, 3)
  prompts[1]?.([2])
  prompts[2]?.([2])
  assert.deepEqual(starts, ['B', 'C'])
  root.disposeApp()
})

test('malformed results, permission exceptions and native failures settle through the command callback', () => {
  const service = new BgServiceMgr().instance('sync')
  const replies: Error[] = []
  const call = () =>
    service.start({}, (info) => {
      if (info.error instanceof Error) replies.push(info.error)
    })
  app.queryPermission = () => Array(1)
  call()
  app.queryPermission = () => {
    throw Error('query failed')
  }
  call()
  app.queryPermission = () => [0]
  app.requestPermission = () => {
    throw Error('prompt failed')
  }
  call()
  app.queryPermission = () => [2]
  native.getAllAppServices = () => {
    throw Error('list failed')
  }
  call()
  native.getAllAppServices = () => []
  native.start = () => {
    throw Error('start failed')
  }
  call()
  assert.deepEqual(
    replies.map((error) => error.message),
    [
      'Unknown permission',
      'query failed',
      'prompt failed',
      'list failed',
      'start failed',
    ],
  )
})

test('a stop from another page waits for native start completion on the same file', () => {
  const root = new BgServiceMgr()
  const a = root.createPage(1).instance('sync')
  const b = root.createPage(2).instance('sync')
  const seen: string[] = []
  let running = false
  let completeStart: ((info: CommandInfo) => void) | undefined
  app.queryPermission = () => [2]
  native.getAllAppServices = () => (running ? ['sync'] : [])
  native.start = (opts) => {
    completeStart = opts.complete_func
    seen.push('start')
    return 0
  }
  native.stop = (opts) => {
    seen.push('stop')
    opts.complete_func({ result: true, file: 'sync' })
    return 0
  }
  a.start()
  b.stop({}, () => seen.push('stopped'))
  assert.deepEqual(seen, ['start'])
  running = true
  completeStart?.({ result: true, file: 'sync' })
  assert.deepEqual(seen, ['start', 'stop', 'stopped'])
  root.disposeApp()
})

test('a service without ZML launch metadata requires its file instead of receiving every message', async () => {
  const { appServicePlugin, BgService } = await import('./service-plugin.ts')
  const root = new BgServiceMgr()
  globals.getApp = () => ({ $m: { BgService: root } })
  globals.__$$module$$__ = { id: 17 }
  const service = appServicePlugin()
  service.onInit()
  assert.throws(() => {
    BgService.onMessage = () => {}
  }, /Missing AppService file/)
  service.onDestroy()
  assert.throws(() => BgService.postMessage({}), /initialized AppService/)
  assert.equal(root._pages.size, 0)
})

test('page teardown drops pending completion callbacks while another page can continue its queue', () => {
  const root = new BgServiceMgr()
  const a = root.createPage(1)
  const b = root.createPage(2)
  const first = a.instance('sync')
  const replies: string[] = []
  let complete: ((info: CommandInfo) => void) | undefined
  app.queryPermission = () => [2]
  native.getAllAppServices = () => []
  native.start = (opts) => {
    complete = opts.complete_func
    return true
  }
  first.start({}, () => replies.push('old'))
  b.instance('sync').start({}, () => replies.push('live'))
  root.releasePage(a)
  assert.equal(first._callbacks.size, 0)
  const old = complete
  old?.({ result: true })
  old?.({ result: true })
  complete?.({ result: true })
  assert.deepEqual(replies, ['live'])
  assert.equal(root._queues.size, 0)
  root.disposeApp()
})
