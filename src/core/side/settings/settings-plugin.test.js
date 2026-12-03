import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'

import { BaseSideService } from '../base-side-service.js'

test('settings delivers cold-start and live changes only to active subscribers', async () => {
  const storage = new EventEmitter()
  const cold = { key: 'cold' }
  const live = { key: 'live' }
  globalThis.Logger = { getLogger: () => ({}) }
  globalThis.settings = { settingsStorage: storage }
  globalThis.sideService = {
    appInfo: { app: {} },
    launchReasons: { settingsChanged: true },
    launchArgs: cold,
  }

  const events = []
  const service = BaseSideService({
    onInit() {
      this.ready = true
    },
    onSettingsChange(event) {
      assert.ok(this.ready)
      events.push(event)
    },
  })
  service.onInit()
  assert.deepEqual(events, [])
  sideService.launchArgs = live
  storage.emit('change', live)
  assert.deepEqual(events, [])
  await wait(10)
  assert.deepEqual(events, [cold, live])
  const warm = { key: 'warm' }
  storage.emit('change', warm)
  assert.deepEqual(events, [cold, live, warm])

  const other = () => {}
  service.settings.onChange(other)
  service.onDestroy()
  service.onInit()
  service.onDestroy()
  await wait(10)
  assert.deepEqual(events, [cold, live, warm])
  assert.deepEqual(storage.listeners('change'), [other])
  service.settings.offChange(other)

  const noHandler = BaseSideService()
  noHandler.onInit()
  noHandler.onDestroy()
  assert.equal(storage.listenerCount('change'), 0)
})

test('full side entry delivers selected files after startup and removes its listener on shutdown', async () => {
  const socket = new EventEmitter()
  globalThis.__DEBUG__ = false
  delete globalThis.__$$R$$__
  globalThis.getApp = () => ({ port2: 1 })
  globalThis.messaging = { peerSocket: socket }
  globalThis.Logger = { getLogger: () => console }
  const files = (globalThis.fs = new EventEmitter())
  globalThis.sideService = {
    appInfo: { app: {} },
    launchReasons: { inputFile: true },
    launchArgs: { filePath: 'cold' },
  }
  const { BaseSideService: full } = await import('../zml-side-service.js')
  const seen = []
  const service = full({
    onInit() {
      this.ready = true
    },
    onInputFile(e) {
      seen.push([this.ready, e.filePath])
    },
  })
  const other = () => {}
  files.on('inputFile', other)
  service.onInit()
  files.emit('inputFile', { filePath: 'queued' })
  assert.deepEqual(seen, [])
  await wait(10)
  files.emit('inputFile', { filePath: 'live' })
  service.onDestroy()
  assert.deepEqual(seen, [
    [true, 'cold'],
    [true, 'queued'],
    [true, 'live'],
  ])
  assert.deepEqual(files.listeners('inputFile'), [other])
  service.onInit()
  service.onDestroy()
  await wait(10)
  assert.equal(seen.length, 3)
})
