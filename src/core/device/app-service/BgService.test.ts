import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventBus } from '../../../shared/event.ts'

interface TestGlobals {
  __$$R$$__: (name: string) => unknown
}

const globals = globalThis as unknown as TestGlobals

test('background services replace only their own listeners and stopAll tolerates stopped services', async (t) => {
  const modules: Record<string, unknown> = {
    '@zos/app-service': { getAllAppServices: () => [] },
    '@zos/utils': { EventBus, qs: {} },
  }
  globals.__$$R$$__ = (name: string) => modules[name] || {}
  const { BgServiceMgr } = await import('./BgService.ts')
  const manager = new BgServiceMgr()
  const first = manager.instance('first')
  const second = manager.instance('second')
  const previous = t.mock.fn()
  const replacement = t.mock.fn()
  const other = t.mock.fn()
  first.onMessage = previous
  first.onMessage = replacement
  second.onMessage = other
  manager.postMessage('one')
  first.onMessage = null
  manager.postMessage('two')
  assert.equal(previous.mock.callCount(), 0)
  assert.equal(replacement.mock.callCount(), 1)
  assert.equal(other.mock.callCount(), 2)

  manager.onMessage = previous
  manager.onMessage = replacement
  first.postMessage('three')
  assert.equal(previous.mock.callCount(), 0)
  assert.equal(replacement.mock.callCount(), 2)
  manager.stopAll()
  manager.postMessage('four')
  assert.equal(other.mock.callCount(), 2)
})

test('closing a page using the same service URL keeps the other page subscribed', async () => {
  const { BgServiceMgr } = await import('./BgService.ts')
  const app = new BgServiceMgr()
  const a = app.createPage()
  const b = app.createPage()
  const calls: string[] = []
  a.instance('sync').onMessage = () => calls.push('a')
  b.instance('sync').onMessage = () => calls.push('b')
  app.releasePage(a)
  app.postMessage('ok')
  assert.deepEqual(calls, ['b'])
  app.disposeApp()
  app.postMessage('closed')
  assert.deepEqual(calls, ['b'])
})
