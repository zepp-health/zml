import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { MessagingPageHost } from './page-plugin.ts'
import type { RequestHandler, RequestReply } from './request-scope.ts'

type Deliver = () => void
type EventListener = (...args: unknown[]) => void

interface TestGlobals {
  __$$R$$__: (name: string) => unknown
  getApp: () => unknown
}

const globals = globalThis as unknown as TestGlobals

const events = new EventEmitter()
const queue: Deliver[] = []
const app = {
  onMessage: (name: string, fn: EventListener) => events.on(name, fn),
  offMessage: (name: string, fn: EventListener) => events.off(name, fn),
  postMessage: (name: string, value: unknown) => {
    queue.push(() => events.emit(name, name, value))
    return true
  },
}
globals.__$$R$$__ = (name: string) => (name === '@zos/app' ? app : {})
const { createRequestScope } = await import('./request-scope.ts')

test('page destruction cancels only its own native request listeners, including queued delivery', async () => {
  const a = createRequestScope()
  const b = createRequestScope()
  const messaging = { request: (value: unknown) => Promise.resolve(value) }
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
  const { pagePlugin } = await import('./page-plugin.ts')
  interface MockMessaging {
    handler: RequestHandler | null
    onCall(): MockMessaging
    onBleChanged(): MockMessaging
    onRequest(cb?: RequestHandler): MockMessaging
    offOnRequest(): void
  }
  const messaging: MockMessaging = {
    handler: null,
    onCall() {
      return this
    },
    onBleChanged() {
      return this
    },
    onRequest(cb) {
      this.handler = cb ?? null
      return this
    },
    offOnRequest() {
      this.handler = null
    },
  }
  globals.getApp = () => ({
    _options: { globalData: { messaging } },
  })
  const page: MessagingPageHost & ReturnType<typeof pagePlugin> = Object.assign(
    { state: {} },
    pagePlugin(),
  )
  let reply: RequestReply | undefined
  page.onRequest = (_: unknown, res: RequestReply) => {
    reply = res
  }
  const responses: unknown[] = []
  page.onInit()
  messaging.handler?.({}, (_: unknown, value: unknown) => responses.push(value))
  const stale = reply
  page.onDestroy()
  page.onInit()
  messaging.handler?.({}, (_: unknown, value: unknown) => responses.push(value))
  stale?.(null, 'stale')
  reply?.(null, 'live')
  page.onDestroy()
  assert.deepEqual(responses, ['live'])
})

test('concurrent pages get independent native replies even when random prefixes match', async (t) => {
  t.mock.method(Math, 'random', () => 0)
  const messaging = { request: async (value: unknown) => value }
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
