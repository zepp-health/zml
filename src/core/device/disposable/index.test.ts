import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MGR, AppGlobalThis, getModuleId } from '../../common/global.ts'
import { appPlugin } from './app-plugin.ts'
import type { DisposableAppHost } from './app-plugin.ts'

interface TestLifecycleObject {
  [key: string]: unknown
  onCreate(): void
  onInit(): void
  onDestroy(): void
}

interface TestGlobals {
  getApp: () => unknown
  App: (opts: Record<string, unknown>) => TestLifecycleObject
  Page: (opts: Record<string, unknown>) => TestLifecycleObject
}

const globals = globalThis as unknown as TestGlobals

test('disposable consumers can be imported before the App provider is installed', async () => {
  globals.getApp = () => undefined
  const api = await import('./index.ts')
  const { pagePlugin } = await import('./page-plugin.ts')
  assert.throws(
    () => api.IDisposable(class {}),
    /Missing ZML App module "Dispose"/,
  )
  assert.throws(() => pagePlugin({}), /Missing ZML App module "Dispose"/)
  const owner: DisposableAppHost = {}
  const hooks = appPlugin(owner)
  globals.getApp = () => owner
  const resource = new (api.IDisposable(class {}))()
  api.Disposable.safeDispose(resource)
  assert.equal(
    api.Disposable.DisposedError,
    owner.$m?.Dispose?.Disposable.DisposedError,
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
  const app: DisposableAppHost = {}
  const appHooks = appPlugin(app)
  globals.getApp = () => app
  new AppGlobalThis().setValue(MGR, { [getModuleId()]: {} })
  const { pagePlugin } = await import('./page-plugin.ts')
  const { getAppDisposer, getModuleDisposer, Disposable } = await import(
    './index.ts'
  )
  const page: Record<string, unknown> = {}
  const pageHooks = pagePlugin(page)
  const disposer = getModuleDisposer()
  assert.ok(disposer)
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
  const { pagePlugin: globalPage } = await import('../global/page-plugin.ts')
  const { appPlugin: globalApp } = await import('../global/app-plugin.ts')
  const owner = { $m: { existing: true } }
  const app = globalApp(owner)
  assert.ok(owner.$m.existing)
  const old = globalPage()
  const current = globalPage()
  const modules = new AppGlobalThis().getValue(MGR) as Record<string, unknown>
  const scope = modules[getModuleId()]
  old.onDestroy()
  assert.equal(modules[getModuleId()], scope)
  current.onDestroy()
  assert.equal(modules[getModuleId()], undefined)
  app.onDestroy()
  assert.equal(new AppGlobalThis().getValue(MGR), undefined)
  const { IDisposable } = await import('../../common/disposable.ts')
  const { create, safeDispose } = await import('../../common/idisposable.ts')
  const root = new (IDisposable(class {}))()
  safeDispose(root)
  let released = 0
  root.registerForDispose(create(() => released++))
  assert.equal(released, 1)
})

test('App teardown releases a surviving page and late Page teardown preserves its replacement', async () => {
  const { BaseApp } = await import('../base-app.ts')
  const { BasePage } = await import('../base-page.ts')
  const { appPlugin: globalApp } = await import('../global/app-plugin.ts')
  const { pagePlugin: globalPage } = await import('../global/page-plugin.ts')
  const { pagePlugin, Disposable, getModuleDisposer } = await import(
    './page-plugin.ts'
  )
  BaseApp.use(globalApp).use(appPlugin)
  BasePage.use(pagePlugin).use(globalPage)
  const app = globals.App(BaseApp())
  globals.getApp = () => app
  app.onCreate()
  let released = 0
  const appRoot = app[Disposable.dispose] as { _disposables: Set<unknown> }
  const failing = globals.Page(
    BasePage({
      onInit() {
        getModuleDisposer()?.registerForDispose(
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
  const old = globals.Page(BasePage())
  old.onInit()
  const root = getModuleDisposer()
  assert.ok(root)
  root.registerForDispose(Disposable.create(() => released++))
  app.onDestroy()
  assert.equal(root.disposed, true)
  assert.equal(released, 2)

  app.onCreate()
  const current = globals.Page(BasePage())
  current.onInit()
  const replacement = getModuleDisposer()
  old.onDestroy()
  assert.equal(getModuleDisposer(), replacement)
  assert.equal(released, 2)
  current.onDestroy()
  app.onDestroy()
})

test('cleanup tokens work once across reentry, repeated disposal and exceptions', async () => {
  const api = await import('../../common/idisposable.ts')
  let calls = 0
  const token = api.create(() => {
    calls++
    if (calls === 1) api.safeDispose(token)
    throw Error('callback failed')
  })
  assert.match((api.safeDispose(token) as Error).message, /callback failed/)
  assert.equal(api.safeDispose(token), undefined)
  assert.equal(calls, 1)
})

test('a failing cleanup getter cannot prevent the remaining resources or owner from being released', async () => {
  const api = await import('../../common/idisposable.ts')
  const { IDisposable } = await import('../../common/disposable.ts')
  const releases: string[] = []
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
