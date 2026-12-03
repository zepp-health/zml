import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MGR, AppGlobalThis, getModuleId } from '../../common/global.js'
import { appPlugin } from './app-plugin.js'

test('disposable consumers can be imported before the App provider is installed', async () => {
  globalThis.getApp = () => undefined
  const api = await import('./index.js')
  const { pagePlugin } = await import('./page-plugin.js')
  assert.throws(
    () => api.IDisposable(class {}),
    /Missing ZML App module "Dispose"/,
  )
  assert.throws(() => pagePlugin({}), /Missing ZML App module "Dispose"/)
  const owner = {}
  const hooks = appPlugin(owner)
  globalThis.getApp = () => owner
  const resource = new (api.IDisposable(class {}))()
  api.Disposable.safeDispose(resource)
  assert.equal(
    api.Disposable.DisposedError,
    owner.$m.Dispose.Disposable.DisposedError,
  )
  assert.throws(() => resource.checkIfDisposed(), api.Disposable.DisposedError)
  hooks.onDestroy()
  assert.throws(
    () => api.Disposable.checkDisposed(resource),
    api.Disposable.DisposedError,
  )
  assert.throws(() => pagePlugin({}), /Missing ZML App module "Dispose"/)
})

test('public disposal helpers find the app and page resources and release each once', async (t) => {
  const app = {}
  const appHooks = appPlugin(app)
  globalThis.getApp = () => app
  new AppGlobalThis().setValue(MGR, { [getModuleId()]: {} })
  const { pagePlugin } = await import('./page-plugin.js')
  const { getAppDisposer, getModuleDisposer, Disposable } = await import(
    './index.js'
  )
  const page = {}
  const pageHooks = pagePlugin(page)
  const disposer = getModuleDisposer()
  assert.equal(getAppDisposer(), app[Disposable.dispose])
  assert.equal(disposer, page[Disposable.dispose])
  disposer.checkIfDisposed()
  const release = t.mock.fn()
  disposer.registerForDispose(Disposable.create(release))
  pageHooks.onDestroy()
  pageHooks.onDestroy()
  assert.equal(release.mock.callCount(), 1)
  assert.throws(() => disposer.checkIfDisposed(), Disposable.DisposedError)
  assert.equal(getModuleDisposer(), undefined)
  appHooks.onDestroy()
  assert.equal(getAppDisposer(), undefined)
})

test('late registrations are disposed immediately and old page teardown preserves a replacement scope', async () => {
  const { pagePlugin: globalPage } = await import('../global/page-plugin.js')
  const { appPlugin: globalApp } = await import('../global/app-plugin.js')
  const owner = { $m: { existing: true } }
  const app = globalApp(owner)
  assert.ok(owner.$m.existing)
  const old = globalPage()
  const current = globalPage()
  const modules = new AppGlobalThis().getValue(MGR)
  const scope = modules[getModuleId()]
  old.onDestroy()
  assert.equal(modules[getModuleId()], scope)
  current.onDestroy()
  assert.equal(modules[getModuleId()], undefined)
  app.onDestroy()
  assert.equal(new AppGlobalThis().getValue(MGR), undefined)
  const { IDisposable } = await import('../../common/disposable.js')
  const { create, safeDispose } = await import('../../common/idisposable.js')
  const root = new (IDisposable(class {}))()
  safeDispose(root)
  let released = 0
  root.registerForDispose(create(() => released++))
  assert.equal(released, 1)
})

test('App teardown releases a surviving page and late Page teardown preserves its replacement', async () => {
  const { BaseApp } = await import('../base-app.js')
  const { BasePage } = await import('../base-page.js')
  const { appPlugin: globalApp } = await import('../global/app-plugin.js')
  const { pagePlugin: globalPage } = await import('../global/page-plugin.js')
  const { pagePlugin, Disposable, getModuleDisposer } = await import(
    './page-plugin.js'
  )
  BaseApp.use(globalApp).use(appPlugin)
  BasePage.use(pagePlugin).use(globalPage)
  const app = App(BaseApp())
  globalThis.getApp = () => app
  app.onCreate()
  let released = 0
  const appRoot = app[Disposable.dispose]
  const failing = Page(
    BasePage({
      onInit() {
        getModuleDisposer().registerForDispose(
          Disposable.create(() => released++),
        )
        throw Error('failed startup')
      },
    }),
  )
  assert.throws(() => failing.onInit(), /failed startup/)
  assert.equal(released, 1)
  assert.equal(getModuleDisposer(), undefined)
  assert.equal(appRoot._disposables.size, 0)
  failing.onDestroy()
  assert.equal(released, 1)
  const old = Page(BasePage())
  old.onInit()
  const root = getModuleDisposer()
  root.registerForDispose(Disposable.create(() => released++))
  app.onDestroy()
  assert.equal(root.disposed, true)
  assert.equal(released, 2)

  app.onCreate()
  const current = Page(BasePage())
  current.onInit()
  const replacement = getModuleDisposer()
  old.onDestroy()
  assert.equal(getModuleDisposer(), replacement)
  assert.equal(released, 2)
  current.onDestroy()
  app.onDestroy()
})

test('cleanup tokens work once across reentry, repeated disposal and exceptions', async () => {
  const api = await import('../../common/idisposable.js')
  let calls = 0
  const token = api.create(() => {
    calls++
    if (calls === 1) api.safeDispose(token)
    throw Error('callback failed')
  })
  assert.match(api.safeDispose(token).message, /callback failed/)
  assert.equal(api.safeDispose(token), undefined)
  assert.equal(calls, 1)
})

test('a failing cleanup getter cannot prevent the remaining resources or owner from being released', async () => {
  const api = await import('../../common/idisposable.js')
  const { IDisposable } = await import('../../common/disposable.js')
  const releases = []
  const owner = new (IDisposable(
    class {
      dispose() {
        releases.push('owner')
      }
    },
  ))()
  const broken = {
    get [api.dispose]() {
      throw Error('unavailable')
    },
  }
  owner.registerForDispose(
    broken,
    api.create(() => releases.push('resource')),
  )
  api.safeDispose(owner)
  assert.deepEqual(releases, ['resource', 'owner'])
})
