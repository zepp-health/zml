import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'

import {
  BaseSideService,
  type SideServiceEvent,
} from '../base-side-service.ts'

interface SettingsTestGlobals {
  __$$R$$__?: unknown
  __DEBUG__?: boolean
  Logger?: { getLogger: () => Record<string, unknown> | Console }
  settings?: { settingsStorage: EventEmitter }
  sideService?: {
    appInfo: { app: Record<string, unknown> }
    launchReasons: Record<string, boolean>
    launchArgs: Record<string, unknown>
  }
  getApp?: () => { port2: number }
  messaging?: { peerSocket: EventEmitter }
  fs?: EventEmitter
}

const globals = globalThis as typeof globalThis & SettingsTestGlobals

test('settings delivers cold-start and live changes only to active subscribers', async () => {
  const storage = new EventEmitter()
  const cold = { key: 'cold' }
  const live = { key: 'live' }
  globals.Logger = { getLogger: () => ({}) }
  globals.settings = { settingsStorage: storage }
  globals.sideService = {
    appInfo: { app: {} },
    launchReasons: { settingsChanged: true },
    launchArgs: cold,
  }

  const events: SideServiceEvent[] = []
  const service = BaseSideService({
    onInit() {
      this['ready'] = true
    },
    onSettingsChange(event) {
      assert.ok(this['ready'])
      events.push(event)
    },
  })
  service.onInit!()
  assert.deepEqual(events, [])
  globals.sideService.launchArgs = live
  storage.emit('change', live)
  assert.deepEqual(events, [])
  await wait(10)
  assert.deepEqual(events, [cold, live])
  const warm = { key: 'warm' }
  storage.emit('change', warm)
  assert.deepEqual(events, [cold, live, warm])

  const other = () => {}
  service.settings?.onChange(other)
  service.onDestroy!()
  service.onInit!()
  service.onDestroy!()
  await wait(10)
  assert.deepEqual(events, [cold, live, warm])
  assert.deepEqual(storage.listeners('change'), [other])
  service.settings?.offChange(other)

  const noHandler = BaseSideService()
  noHandler.onInit!()
  noHandler.onDestroy!()
  assert.equal(storage.listenerCount('change'), 0)
})

test('full side entry delivers selected files after startup and removes its listener on shutdown', async () => {
  const socket = new EventEmitter()
  globals.__DEBUG__ = false
  delete globals.__$$R$$__
  globals.getApp = () => ({ port2: 1 })
  globals.messaging = { peerSocket: socket }
  globals.Logger = { getLogger: () => console }
  const files = (globals.fs = new EventEmitter())
  globals.sideService = {
    appInfo: { app: {} },
    launchReasons: { inputFile: true },
    launchArgs: { filePath: 'cold' },
  }
  const { BaseSideService: full } = await import('../zml-side-service.ts')
  const seen: unknown[][] = []
  const service = full({
    onInit() {
      this['ready'] = true
    },
    onInputFile(e) {
      seen.push([this['ready'], e.filePath])
    },
  })
  const other = () => {}
  files.on('inputFile', other)
  service.onInit!()
  files.emit('inputFile', { filePath: 'queued' })
  assert.deepEqual(seen, [])
  await wait(10)
  files.emit('inputFile', { filePath: 'live' })
  service.onDestroy!()
  assert.deepEqual(seen, [
    [true, 'cold'],
    [true, 'queued'],
    [true, 'live'],
  ])
  assert.deepEqual(files.listeners('inputFile'), [other])
  service.onInit!()
  service.onDestroy!()
  await wait(10)
  assert.equal(seen.length, 3)
})
