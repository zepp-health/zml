import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { SideReply, SideRequest } from './messaging-plugin.ts'

interface MockPeerSocket extends EventEmitter {
  send?: (frame: unknown) => void
}

interface MessagingTestGlobals {
  __$$R$$__?: unknown
  __DEBUG__?: boolean
  Logger?: { getLogger: () => Console }
  messaging?: { peerSocket?: MockPeerSocket }
  getApp?: () => { port2: number }
}

const globals = globalThis as typeof globalThis & MessagingTestGlobals

delete globals.__$$R$$__
globals.__DEBUG__ = false
globals.Logger = { getLogger: () => console }
globals.messaging = {}

function asRecord(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null)
  return value as Record<string, unknown>
}

test('side-service dispatches custom and HTTP requests and reports a missing handler', async () => {
  const { messagingPlugin } = await import('./messaging-plugin.ts')
  const service = messagingPlugin()
  const responses: unknown[][] = []
  const respond: SideReply = (...args) => responses.push(args)
  service.__onRequest({ method: 'unknown' }, respond)
  service.onRequest = function (req, res) {
    assert.equal(this, service)
    res(null, (req as SideRequest).method)
  }
  service.__onRequest({ method: 'custom' }, respond)
  service.fetch = async () => ({ status: 200, body: 'ok' })
  service.log = () => {}
  await service.__onRequest(
    { method: 'http.request', params: { url: 'local' } },
    respond,
  )
  assert.equal(asRecord(responses[0]?.[0])['message'], 'No request handler registered')
  assert.deepEqual(responses[1], [null, 'custom'])
  assert.equal(asRecord(responses[2]?.[1])['body'], 'ok')
})

test('shared transport routes HTTP once and lets live handlers answer business requests', async () => {
  const socket: MockPeerSocket = new EventEmitter()
  const { messagingPlugin } = await import('./messaging-plugin.ts')
  socket.send = (frame: unknown) => socket.emit('message', frame)
  globals.messaging = { peerSocket: socket }
  globals.getApp = () => ({ port2: 42 })
  const first = messagingPlugin()
  const second = messagingPlugin()
  let fetches = 0
  first.fetch = second.fetch = async () => ({ body: ++fetches })
  first.log = second.log = () => {}
  second.onRequest = (req, reply) => reply(null, (req as SideRequest).params)
  first.onInit()
  second.onInit()
  try {
    const http = asRecord(
      await second.request(
        { method: 'http.request', params: { url: 'local' } },
        { timeout: 200 },
      ),
    )
    assert.equal(http['body'], 1)
    assert.equal(fetches, 1)
    assert.equal(
      await first.request({ method: 'echo', params: 'ok' }, { timeout: 200 }),
      'ok',
    )
  } finally {
    second.onDestroy()
    first.onDestroy()
  }
  assert.equal(socket.listenerCount('message'), 0)
})

test('HTTP failures include synchronous fetch errors and never retry a failed reply', async () => {
  const { messagingPlugin } = await import('./messaging-plugin.ts')
  const service = messagingPlugin()
  service.log = service.error = () => {}
  const req = { params: { url: 'local' } }
  const replies: unknown[] = []
  service.fetch = () => {
    throw new Error('invalid URL')
  }
  await service.httpRequestHandler(req, (error) =>
    replies.push(asRecord(error)['message']),
  )
  assert.deepEqual(replies, ['invalid URL'])
  service.fetch = async () => ({ status: 200 })
  let attempts = 0
  await assert.rejects(
    service.httpRequestHandler(req, () => {
      attempts++
      throw new Error('send failed')
    }),
    /send failed/,
  )
  assert.equal(attempts, 1)
})
