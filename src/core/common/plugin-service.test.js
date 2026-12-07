import assert from 'node:assert/strict'
import { test } from 'node:test'

import { BaseApp } from '../device/base-app.js'
import { BasePage } from '../device/base-page.js'
import { BaseSideService } from '../side/base-side-service.js'

test('app, page and side-service factories keep lifecycle hooks on their own instance', () => {
  globalThis.getApp = () => ({ _options: { globalData: {} } })
  for (const base of [BaseApp, BasePage, BaseSideService]) {
    const calls = []
    const plugin = ({ name }) => ({ onDestroy: () => calls.push(name) })
    assert.equal(base.use(plugin), base)
    const first = base({ name: 'first' })
    const second = base({ name: 'second' })
    first.onDestroy()
    assert.deepEqual(calls, ['first'])
    second.onDestroy()
    assert.deepEqual(calls, ['first', 'second'])
  }
})

test('side-service forwards lifecycle arguments to plugins and application code in order', () => {
  globalThis.Logger = { getLogger: () => console }
  globalThis.sideService = { appInfo: { app: {} }, launchReasons: {} }
  const calls = []
  function hooks(owner) {
    return Object.fromEntries(
      ['onInit', 'onRun', 'onDestroy'].map((name) => [
        name,
        function (...args) {
          calls.push([owner, name, this, args])
        },
      ]),
    )
  }
  BaseSideService.use(hooks('plugin'))
  const service = BaseSideService(hooks('app'))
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
  const events = []
  const original = new Error('user cleanup')
  BasePage.use(({ name }) => ({
    onInit() {
      if (name === 'teardown') events.push('init')
    },
    onDestroy() {
      if (name === 'teardown') events.push('first')
    },
  }))
  BasePage.use(({ name }) => ({
    onDestroy() {
      if (name === 'teardown') {
        events.push('second')
        throw new Error('plugin cleanup')
      }
    },
  }))
  const page = BasePage({
    name: 'teardown',
    onDestroy() {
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
  const events = []
  const failure = new Error('cannot start')
  BasePage.use(
    ({ name }) =>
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
  BasePage.use(
    ({ name }) =>
      name === 'rollback' && {
        onInit() {
          events.push('unexpected start')
        },
        onDestroy() {
          events.push('unexpected destroy')
        },
      },
  )
  BasePage.use(
    ({ name }) =>
      name === 'rollback' && {
        onDestroy() {
          events.push('factory cleanup')
        },
      },
  )
  const page = BasePage({ name: 'rollback' })
  assert.throws(() => page.onInit(), failure)
  page.onDestroy()
  assert.deepEqual(events, ['start', 'factory cleanup', 'rollback'])
})

test('registering the same plugin and arguments twice installs one set of hooks', () => {
  const seen = []
  const plugin = (_, value) => ({
    build() {
      seen.push(value)
    },
  })
  BasePage.use(plugin, 1).use(plugin, 2).use(plugin, 1)
  const page = BasePage()
  page.onInit()
  page.build()
  page.onDestroy()
  page.build()
  assert.deepEqual(seen, [1, 2])
})
