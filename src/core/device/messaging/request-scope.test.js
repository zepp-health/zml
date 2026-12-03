import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'

const events = new EventEmitter()
const queue = []
const app = {
  onMessage: (name, fn) => events.on(name, fn),
  offMessage: (name, fn) => events.off(name, fn),
  postMessage: (name, value) => {
    queue.push(() => events.emit(name, name, value))
    return true
  },
}
globalThis.__$$R$$__ = (name) => (name === '@zos/app' ? app : {})
const { createRequestScope } = await import('./request-scope.js')

test('page destruction cancels only its own native request listeners, including queued delivery', async () => {
  const a = createRequestScope()
  const b = createRequestScope()
  const messaging = { request: (value) => Promise.resolve(value) }
  const first = a.request(messaging, 1)
  const second = b.request(messaging, 2)
  await Promise.resolve()
  assert.equal(events.eventNames().length, 4)
  a.close()
  assert.equal(events.eventNames().length, 2)
  queue.splice(0).forEach((deliver) => deliver())
  await assert.rejects(first, /destroyed/)
  assert.equal(await second, 2)
  assert.equal(events.eventNames().length, 0)
  await assert.rejects(a.request(messaging, 3), /destroyed/)
})

test('a synchronous send failure releases native registrations', async () => {
  const scope = createRequestScope()
  await assert.rejects(
    scope.request(
      {
        request() {
          throw Error('send')
        },
      },
      1,
    ),
    /send/,
  )
  assert.equal(events.eventNames().length, 0)
})

test('a destroyed page cannot reply to an incoming request after it is reopened', async () => {
  const { pagePlugin } = await import('./page-plugin.js')
  const messaging = {
    onCall() {
      return this
    },
    onBleChanged() {
      return this
    },
    onRequest(cb) {
      this.handler = cb
      return this
    },
    offOnRequest() {
      this.handler = null
    },
  }
  globalThis.getApp = () => ({ _options: { globalData: { messaging } } })
  const page = pagePlugin()
  page.state = {}
  let reply
  page.onRequest = (_, res) => {
    reply = res
  }
  const responses = []
  page.onInit()
  messaging.handler({}, (_, value) => responses.push(value))
  const stale = reply
  page.onDestroy()
  page.onInit()
  messaging.handler({}, (_, value) => responses.push(value))
  stale(null, 'stale')
  reply(null, 'live')
  page.onDestroy()
  assert.deepEqual(responses, ['live'])
})

test('concurrent pages get independent native replies even when random prefixes match', async (t) => {
  t.mock.method(Math, 'random', () => 0)
  const messaging = { request: async (value) => value }
  const a = createRequestScope()
  const b = createRequestScope()
  const replies = Promise.all([
    a.request(messaging, 'a'),
    b.request(messaging, 'b'),
  ])
  await Promise.resolve()
  queue
    .splice(0)
    .reverse()
    .forEach((deliver) => deliver())
  assert.deepEqual(await replies, ['a', 'b'])
  assert.equal(events.eventNames().length, 0)
})
