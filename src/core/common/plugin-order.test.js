import assert from 'node:assert/strict'
import { test } from 'node:test'

import { installLifecycle, pluginService } from './plugin-service.js'

function host() {
  function Base(options = {}) {
    return installLifecycle(Base, options, 'onInit', {})
  }
  Object.assign(Base, pluginService)
  Base.init()
  return Base
}

test('mixed plugins install methods immediately and unwind in reverse installation order', () => {
  const Base = host()
  const events = []
  function hooks(name) {
    return {
      onInit() {
        events.push(name)
      },
      onDestroy() {
        events.push('-' + name)
      },
    }
  }
  Base.use(() => ({
    ...hooks('first'),
    value() {
      return 1
    },
  }))
    .use({
      ...hooks('object'),
      value() {
        return 2
      },
    })
    .use((instance) => {
      assert.equal(instance.value(), 2)
      return {
        ...hooks('last'),
        value() {
          return 3
        },
      }
    })
  const page = Base()
  assert.equal(page.value(), 3)
  page.onInit()
  page.onDestroy()
  assert.deepEqual(events, [
    'first',
    'object',
    'last',
    '-last',
    '-object',
    '-first',
  ])
})

test('dependencies order a diamond and unnamed plugins retain their position among ready entries', () => {
  const Base = host()
  const factories = []
  const lifecycles = []
  function plugin(id, requires) {
    return Object.assign(
      (instance) => {
        for (const dependency of requires)
          assert.equal(instance[dependency](), dependency)
        factories.push(id)
        return {
          [id]: () => id,
          onInit() {
            lifecycles.push(id)
          },
          onDestroy() {
            lifecycles.push('-' + id)
          },
        }
      },
      { pluginId: id, requires },
    )
  }
  const shared = plugin('storage', [])
  Base.use(plugin('view', ['cache', 'history']))
    .use({
      onInit() {
        lifecycles.push('free')
      },
    })
    .use(plugin('cache', ['storage']))
    .use(plugin('history', ['storage']))
    .use(shared)
    .use(shared)
  const page = Base()
  assert.deepEqual(factories, ['storage', 'cache', 'history', 'view'])
  page.onInit()
  page.onDestroy()
  assert.deepEqual(lifecycles, [
    'free',
    'storage',
    'cache',
    'history',
    'view',
    '-view',
    '-history',
    '-cache',
    '-storage',
  ])
})

test('invalid graphs fail before installation and missing dependencies can be registered and retried', () => {
  const Base = host()
  let calls = 0
  const factory = (pluginId, ...requires) =>
    Object.assign(
      () => {
        calls++
      },
      { pluginId, requires },
    )
  Base.use(factory('start')).use(factory('consumer', 'provider'))
  assert.throws(() => Base(), /consumer.*missing.*provider/)
  assert.equal(calls, 0)
  Base.use(factory('provider'))
  Base()
  assert.equal(calls, 3)
  assert.throws(() => Base.use(factory('provider')), /Duplicate.*provider/)
  Base.use(factory('left', 'right')).use(factory('right', 'left'))
  assert.throws(
    () => Base(),
    /cycle: (left -> right -> left|right -> left -> right)/,
  )
  assert.equal(calls, 3)
  assert.throws(
    () => Base.use(Object.assign(() => {}, { requires: 'provider' })),
    /requires/,
  )
})

test('new registrations affect future instances and named factory failure releases earlier construction resources', () => {
  const Base = host()
  const events = []
  const late = {
    late() {
      return true
    },
  }
  Base.use(function () {
    this.use(late)
    return {
      onDestroy() {
        events.push('release')
      },
    }
  })
  const existing = Base()
  assert.equal(existing.late, undefined)
  assert.equal(Base().late(), true)
  const failure = new Error('missing native service')
  Base.use(
    Object.assign(
      () => {
        throw failure
      },
      { pluginId: 'native' },
    ),
  )
  Base.use(
    Object.assign(
      () => {
        events.push('consumer')
      },
      { pluginId: 'consumer', requires: ['native'] },
    ),
  )
  assert.throws(() => Base(), failure)
  assert.deepEqual(events, ['release'])
  existing.onDestroy()
  assert.deepEqual(events, ['release', 'release'])
})

test('App and Page coordinate their separate global scopes and disposable dependencies', async () => {
  const { BaseApp } = await import('../device/base-app.js')
  const { BasePage } = await import('../device/base-page.js')
  const { appPlugin: globalApp } = await import(
    '../device/global/app-plugin.js'
  )
  const { appPlugin: disposeApp } = await import(
    '../device/disposable/app-plugin.js'
  )
  const { pagePlugin: globalPage } = await import(
    '../device/global/page-plugin.js'
  )
  const { getAppGlobalModules } = await import('../device/utils.js')
  globalThis.getApp = () => undefined
  assert.throws(
    () => getAppGlobalModules('Dispose'),
    /Missing ZML App module "Dispose"/,
  )
  const modules = { test: {} }
  const app = App(BaseApp.use(disposeApp).use(globalApp)({ $m: modules }))
  globalThis.getApp = () => app
  app.onCreate()
  assert.equal(app.$m, modules)
  const { pagePlugin: disposePage, getModuleDisposer } = await import(
    '../device/disposable/page-plugin.js'
  )
  BasePage.use(disposePage)
  assert.throws(() => BasePage(), /zml.disposable.*missing.*zml.global/)
  const page = BasePage.use(globalPage)()
  page.onInit()
  const disposer = getModuleDisposer()
  assert.equal(disposer.disposed, false)
  page.onDestroy()
  assert.equal(disposer.disposed, true)
  assert.equal(getModuleDisposer(), undefined)
  app.onDestroy()
})

test('page messaging and file transfer require an initialized App at page startup', async () => {
  const { pagePlugin: messaging } = await import(
    '../device/messaging/page-plugin.js'
  )
  const { pagePlugin: transfer } = await import(
    '../device/file-transfer/page-plugin.js'
  )
  const Base = host().use(messaging).use(transfer)
  const data = {}
  globalThis.getApp = () => ({ _options: { globalData: data } })
  const page = Base({ state: {} })
  assert.throws(() => page.onInit(), /globalData.messaging/)
  data.messaging = {
    onCall() {
      return this
    },
    onRequest() {
      return this
    },
    onBleChanged() {
      return this
    },
  }
  assert.throws(() => page.onInit(), /globalData.fileTransferLib/)
  const sent = []
  data.fileTransferLib = {
    onFile() {},
    sendFile(path) {
      sent.push(path)
    },
  }
  page.onInit()
  page.sendFile('ok')
  assert.deepEqual(sent, ['ok'])
  page.onDestroy()
})

test('restarting a host reacquires factory resources using its original dependency order', () => {
  const Base = host()
  const events = []
  let cycle = 0
  const provider = Object.assign(
    (instance) => {
      const id = (instance.resource = ++cycle)
      return {
        current() {
          return id
        },
        onDestroy() {
          events.push('release ' + id)
        },
      }
    },
    { pluginId: 'provider' },
  )
  const consumer = Object.assign(
    (instance) => {
      const id = instance.resource
      return {
        onInit() {
          events.push('use ' + id)
        },
      }
    },
    { pluginId: 'consumer', requires: ['provider'] },
  )
  const page = Page(Base.use(consumer).use(provider)())
  page.onInit()
  page.onDestroy()
  Base.use(() => {
    throw Error('added later')
  })
  page.onInit()
  assert.equal(page.current(), 2)
  page.onDestroy()
  assert.deepEqual(events, ['use 1', 'release 1', 'use 2', 'release 2'])
})

test('destroying in the business pause hook prevents further hooks on the released instance', () => {
  const Base = host().use({
    onPause() {
      assert.fail('released plugin paused')
    },
  })
  const options = installLifecycle(Base, {}, 'onInit', {
    onPause() {
      this.onDestroy()
    },
  })
  options.onInit()
  options.onPause()
})
