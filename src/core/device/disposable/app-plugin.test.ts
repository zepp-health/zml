import { it, describe } from 'node:test'
import { equal, ok } from 'node:assert/strict'

import { appPlugin, Disposable } from './app-plugin.ts'
import { BaseApp } from '../base-app.ts'

interface TestAppResult {
  [key: string]: unknown
  onCreate(): void
  onDestroy(): void
}

interface TestGlobals {
  App: (opts: Record<string, unknown>) => TestAppResult
}

const globals = globalThis as unknown as TestGlobals

describe('app-plugin', () => {
  it('create', (t) => {
    BaseApp.use(appPlugin)
    const spy = t.mock.fn()

    const result = globals.App(
      BaseApp({
        onCreate() {
          console.log(this[Disposable.dispose])
          ok(this['$m'])
          spy()
        },
      }),
    )

    result.onCreate()
    equal(spy.mock.callCount(), 1)
    ok(result['$m'])
  })

  it('destroy', (t) => {
    BaseApp.use(appPlugin)
    const spy = t.mock.fn()

    const result = globals.App(
      BaseApp({
        onDestroy() {
          spy()
        },
      }),
    )

    result.onDestroy()
    equal(spy.mock.callCount(), 1)
    ok(result['$m'])
  })
})
