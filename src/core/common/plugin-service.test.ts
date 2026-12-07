import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BaseApp } from '../device/base-app.ts'
import { BasePage } from '../device/base-page.ts'
import { BaseSideService } from '../side/base-side-service.ts'
import type { PluginServiceHost } from './plugin-service.ts'

interface TestInstance {
  [key: string]: unknown
  name?: string
  onInit: (...args: unknown[]) => void
  onRun: (...args: unknown[]) => void
  build: (...args: unknown[]) => void
  onDestroy: (...args: unknown[]) => void
}

type HostFactory = ((options?: Record<string, unknown>) => TestInstance) &
  PluginServiceHost

interface TestGlobals {
  getApp: () => unknown
  Logger: { getLogger: () => Console }
  sideService: { appInfo: { app: Record<string, unknown> }; launchReasons: Record<string, unknown> }
}

const testGlobal = globalThis as unknown as TestGlobals

function asHost(value: unknown): HostFactory {
  return value as HostFactory
}

test('app, page and side-service factories keep lifecycle hooks on their own instance', () => {
  testGlobal.getApp = () => ({ _options: { globalData: {} } })
  for (const base of [BaseApp, BasePage, BaseSideService]) {
    const calls: string[] = []
    const plugin = ({ name }: { name: string }) => ({
      onDestroy: () => calls.push(name),
    })
    const baseHost = asHost(base)
    assert.equal(baseHost.use(plugin), base)
    const first = baseHost({ name: 'first' })
    const second = baseHost({ name: 'second' })
    first.onDestroy()
    assert.deepEqual(calls, ['first'])
    second.onDestroy()
    assert.deepEqual(calls, ['first', 'second'])
  }
})

test('side-service forwards lifecycle arguments to plugins and application code in order', () => {
  testGlobal.Logger = { getLogger: () => console }
  testGlobal.sideService = { appInfo: { app: {} }, launchReasons: {} }
  const calls: unknown[][] = []
  function hooks(owner: string) {
    return Object.fromEntries(
      ['onInit', 'onRun', 'onDestroy'].map((name) => [
        name,
        function (this: unknown, ...args: unknown[]) {
          calls.push([owner, name, this, args])
        },
      ]),
    )
  }
  const sideHost = asHost(BaseSideService)
  sideHost.use(hooks('plugin'))
  const service = sideHost(hooks('app'))
  const args = [{ key: 'value' }, 'extra']
  service.onInit(...args)
  service.onRun(...args)
  service.onDestroy(...args)
  assert.deepEqual(calls, [
    ['plugin', 'onInit', service, args],
    ['app', 'onInit', service, args],
    ['plugin', 'onRun', service, args],
    ['app', 'onRun', service, args],
    ['app', 'onDestroy', service, args],
    ['plugin', 'onDestroy', service, args],
  ])
})

test('destroy completes every hook in reverse order and preserves the first failure', () => {
  const events: string[] = []
  const original = new Error('user cleanup')
  const pageHost = asHost(BasePage)
  pageHost.use(({ name }: TestInstance) => ({
    onInit() {
      if (name === 'teardown') events.push('init')
    },
    onDestroy() {
      if (name === 'teardown') events.push('first')
    },
  }))
  pageHost.use(({ name }: TestInstance) => ({
    onDestroy() {
      if (name === 'teardown') {
        events.push('second')
        throw new Error('plugin cleanup')
      }
    },
  }))
  const page = pageHost({
    name: 'teardown',
    onDestroy(this: TestInstance) {
      events.push('user')
      this.onDestroy()
      throw original
    },
  })
  page.onInit()
  page.onInit()
  assert.throws(() => page.onDestroy(), original)
  page.onDestroy()
  assert.deepEqual(events, ['init', 'user', 'second', 'first'])
})

test('initialization failure rolls back the partially started plugin and factory resources', () => {
  const events: string[] = []
  const failure = new Error('cannot start')
  const pageHost = asHost(BasePage)
  pageHost.use(
    ({ name }: TestInstance) =>
      name === 'rollback' && {
        onInit() {
          events.push('start')
          throw failure
        },
        onDestroy() {
          events.push('rollback')
        },
      },
  )
  pageHost.use(
    ({ name }: TestInstance) =>
      name === 'rollback' && {
        onInit() {
          events.push('unexpected start')
        },
        onDestroy() {
          events.push('unexpected destroy')
        },
      },
  )
  pageHost.use(
    ({ name }: TestInstance) =>
      name === 'rollback' && {
        onDestroy() {
          events.push('factory cleanup')
        },
      },
  )
  const page = pageHost({ name: 'rollback' })
  assert.throws(() => page.onInit(), failure)
  page.onDestroy()
  assert.deepEqual(events, ['start', 'factory cleanup', 'rollback'])
})

test('registering the same plugin and arguments twice installs one set of hooks', () => {
  const seen: unknown[] = []
  const plugin = (_: unknown, value: unknown) => ({
    build() {
      seen.push(value)
    },
  })
  const pageHost = asHost(BasePage)
  pageHost.use(plugin, 1).use(plugin, 2).use(plugin, 1)
  const page = pageHost()
  page.onInit()
  page.build()
  page.onDestroy()
  page.build()
  assert.deepEqual(seen, [1, 2])
})
