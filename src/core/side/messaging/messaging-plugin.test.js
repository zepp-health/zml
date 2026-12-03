import assert from 'node:assert/strict'
import { test } from 'node:test'

delete globalThis.__$$R$$__
globalThis.__DEBUG__ = false
globalThis.Logger = { getLogger: () => console }
globalThis.messaging = {}

test('side-service dispatches custom and HTTP requests and reports a missing handler', async () => {
  const { messagingPlugin } = await import('./messaging-plugin.js')
  const service = messagingPlugin()
  const responses = []
  const respond = (...args) => responses.push(args)
  service.__onRequest({ method: 'unknown' }, respond)
  service.onRequest = function (req, res) {
    assert.equal(this, service)
    res(null, req.method)
  }
  service.__onRequest({ method: 'custom' }, respond)
  service.fetch = async () => ({ status: 200, body: 'ok' })
  service.log = () => {}
  await service.__onRequest(
    { method: 'http.request', params: { url: 'local' } },
    respond,
  )
  assert.equal(responses[0][0].message, 'No request handler registered')
  assert.deepEqual(responses[1], [null, 'custom'])
  assert.equal(responses[2][1].body, 'ok')
})

test('shared transport routes HTTP once and lets live handlers answer business requests', async () => {
  const { EventEmitter } = await import('node:events')
  const { messagingPlugin } = await import('./messaging-plugin.js')
  const socket = new EventEmitter()
  socket.send = (frame) => socket.emit('message', frame)
  globalThis.messaging = { peerSocket: socket }
  globalThis.getApp = () => ({ port2: 42 })
  const first = messagingPlugin()
  const second = messagingPlugin()
  let fetches = 0
  first.fetch = second.fetch = async () => ({ body: ++fetches })
  first.log = second.log = () => {}
  second.onRequest = (req, reply) => reply(null, req.params)
  first.onInit()
  second.onInit()
  try {
    const http = await second.request(
      { method: 'http.request', params: { url: 'local' } },
      { timeout: 200 },
    )
    assert.equal(http.body, 1)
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
  const { messagingPlugin } = await import('./messaging-plugin.js')
  const service = messagingPlugin()
  service.log = service.error = () => {}
  const req = { params: { url: 'local' } }
  const replies = []
  service.fetch = () => {
    throw new Error('invalid URL')
  }
  await service.httpRequestHandler(req, (error) => replies.push(error.message))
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
