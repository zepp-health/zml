import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'

globalThis.__DEBUG__ = false
const {
  MessageBuilder,
  MessageErrorCode,
  MessagePayloadDataTypeOp,
  MessagePayloadOpCode,
  MessagePayloadType,
} = await import('./message.js')
const { wrapperMessage } = await import('../core/common/message.js')

function device(send = () => true) {
  const ble = { addListener() {}, connectStatus: () => true, send }
  const transport = new MessageBuilder({ ble, appSidePort: 1 })
  transport.waitingShakePromise = Promise.resolve()
  return transport
}

test('BLE disconnect rejects every in-flight request and ignores late responses', async () => {
  const transport = device()
  const requests = Promise.allSettled([
    transport.request('a', { timeout: 100 }),
    transport.request('b', { timeout: 100 }),
  ])
  await Promise.resolve()
  const ids = [...transport.handlers.keys()]
  assert.equal(ids.length, 2)
  transport.emit('bleStatusChanged', false)
  for (const result of await requests) {
    assert.equal(result.status, 'rejected')
    assert.equal(result.reason.code, MessageErrorCode.BLE_CLOSE)
  }
  assert.equal(transport.getRequestCount(), 0)
  for (const traceId of ids) transport.emit('response', { traceId })
})

test('cancel clears queued requests and leaves later responses working', async () => {
  const transport = device()
  const messaging = wrapperMessage(transport)
  const queued = transport.request('first', { timeout: 100 })
  messaging.cancelAllRequest()
  await assert.rejects(queued, { code: MessageErrorCode.APP_CLOSE })
  const retry = transport.request('retry', { timeout: 100 })
  await Promise.resolve()
  const [traceId] = transport.handlers.keys()
  transport.emit('response', {
    traceId,
    dataType: MessagePayloadDataTypeOp.TEXT,
    payload: Buffer.from('ok'),
  })
  assert.equal(await retry, 'ok')
})

test('send failures reject handshake and request promises and clear pending work', async () => {
  const error = new Error('send failed')
  const transport = device(() => {
    throw error
  })
  await assert.rejects(transport.request('ping', { timeout: 10 }), error)
  assert.equal(transport.getRequestCount(), 0)
  await assert.rejects(wrapperMessage(transport).request('ping'), error)
  assert.equal(transport.shakeTimer, 0)
})

test('side-service restart keeps one socket listener and one call handler', async () => {
  const deviceRuntime = globalThis.__$$R$$__
  delete globalThis.__$$R$$__
  try {
    const socket = new EventEmitter()
    socket.send = () => {}
    globalThis.messaging = { peerSocket: socket }
    globalThis.getApp = () => ({ port2: 42 })
    const transport = new MessageBuilder()
    const side = wrapperMessage(transport)
    const calls = []
    function onCall(data) {
      calls.push(data)
    }
    side.onCall(onCall).start()
    side.stop()
    assert.equal(socket.listenerCount('message'), 0)
    side.onCall(onCall).start()
    assert.equal(socket.listenerCount('message'), 1)
    socket.emit(
      'message',
      transport.buildPayload({
        traceId: 2,
        spanId: 3,
        seqId: 0,
        totalLength: 2,
        type: MessagePayloadType.Notify,
        opCode: MessagePayloadOpCode.Finished,
        contentType: MessagePayloadDataTypeOp.TEXT,
        dataType: MessagePayloadDataTypeOp.EMPTY,
        payload: Buffer.from('hi'),
      }),
    )
    assert.deepEqual(calls, ['hi'])
    side.stop()
  } finally {
    globalThis.__$$R$$__ = deviceRuntime
    delete globalThis.messaging
  }
})

test('binary views and empty payloads round-trip through public call and request', async () => {
  const runtime = globalThis.__$$R$$__
  delete globalThis.__$$R$$__
  try {
    const socket = new EventEmitter()
    socket.send = (frame) => socket.emit('message', frame)
    globalThis.messaging = { peerSocket: socket }
    globalThis.getApp = () => ({ port2: 1 })
    const side = wrapperMessage(new MessageBuilder())
    const calls = []
    side
      .onCall((data) => calls.push(data))
      .onRequest((data, respond) => respond(null, data))
      .start()
    const bytes = Uint8Array.of(11, 22, 33, 44)
    const view = new DataView(bytes.buffer, 1, 2)
    await side.call(view)
    assert.deepEqual(new Uint8Array(calls[0]), bytes.slice(1, 3))
    assert.deepEqual(
      await side.request(view, { timeout: 100 }),
      Buffer.from([22, 33]),
    )
    assert.equal(await side.request('', { timeout: 100 }), '')
    assert.equal(
      (await side.request(new ArrayBuffer(0), { timeout: 100 })).length,
      0,
    )
    socket.send = () => {}
    side.stop()
  } finally {
    globalThis.__$$R$$__ = runtime
    delete globalThis.messaging
  }
})

test('fragment sessions isolate spans, tolerate reordering and duplicates, and release partial messages on disconnect', () => {
  const transport = device()
  const read = []
  const errors = []
  transport.on('call', ({ payload }) => read.push(payload.toString()))
  transport.on('error', (error) => errors.push(error))
  const chunk = (spanId, seqId, value, last = false) =>
    transport.buildPayload({
      traceId: 42,
      spanId,
      seqId,
      totalLength: 2,
      type: MessagePayloadType.Notify,
      opCode: last
        ? MessagePayloadOpCode.Finished
        : MessagePayloadOpCode.Continued,
      contentType: MessagePayloadDataTypeOp.TEXT,
      dataType: 0,
      payload: Buffer.from(value),
    })
  const final = chunk(1, 1, 'b', true)
  transport.onMessage(final)
  transport.onMessage(final)
  transport.onMessage(chunk(2, 0, 'x'))
  transport.onMessage(chunk(1, 0, 'a'))
  transport.onMessage(chunk(2, 1, 'y', true))
  assert.deepEqual(read, ['ab', 'xy'])
  assert.deepEqual(errors, [])
  assert.equal(transport.sessionMgr.sessions.size, 0)
  transport.onMessage(chunk(3, 0, 'p'))
  transport.resetConnection()
  assert.equal(transport.sessionMgr.sessions.size, 0)
})

test('business callback errors leave no assembled session, and delayed replies cannot cross disconnect', () => {
  const transport = device()
  let reply
  transport.on('request', ({ response }) => {
    reply = response
    throw new Error('handler failure')
  })
  const packet = transport.buildPayload({
    traceId: 0,
    spanId: 1,
    seqId: 0,
    totalLength: 1,
    type: MessagePayloadType.Request,
    opCode: MessagePayloadOpCode.Finished,
    contentType: MessagePayloadDataTypeOp.TEXT,
    dataType: MessagePayloadDataTypeOp.TEXT,
    payload: Buffer.from('a'),
  })
  assert.throws(() => transport.onMessage(packet), /handler failure/)
  assert.equal(transport.sessionMgr.sessions.size, 0)
  transport.resetConnection()
  transport.sendMsg = () => assert.fail('stale response')
  reply({ data: 'late' })
})

test('RPC response uses the requested encoding and conveys errors on raw requests', async () => {
  const runtime = globalThis.__$$R$$__
  delete globalThis.__$$R$$__
  const socket = new EventEmitter()
  socket.send = (frame) => socket.emit('message', frame)
  globalThis.messaging = { peerSocket: socket }
  globalThis.getApp = () => ({ port2: 1 })
  const side = wrapperMessage(new MessageBuilder())
  try {
    side
      .onRequest((req, reply) => {
        if (req.method === 'empty') return reply(null)
        if (req.method === 'text') return reply(null, 'ok')
        if (req.method === 'binary')
          return reply(null, Uint8Array.of(1, 2), { dataType: 'bin' })
        reply({ message: 'unknown method' })
      })
      .start()
    assert.equal(
      await side.request(
        { method: 'text' },
        { timeout: 100, dataType: 'text' },
      ),
      'ok',
    )
    assert.deepEqual(
      await side.request({ method: 'binary' }, { timeout: 100 }),
      Buffer.from([1, 2]),
    )
    assert.equal(
      (
        await side.request(
          { method: 'empty' },
          { dataType: 'empty', timeout: 100 },
        )
      ).length,
      0,
    )
    for (const data of ['raw', Uint8Array.of(3), { method: 'unknown' }]) {
      await assert.rejects(side.request(data, { timeout: 100 }), {
        message: 'unknown method',
      })
    }
  } finally {
    side.stop()
    globalThis.__$$R$$__ = runtime
    delete globalThis.messaging
  }
})

test('reinitializing message listeners and changing subscribers during dispatch do not duplicate delivery', () => {
  const transport = device()
  const api = wrapperMessage(transport)
  const seen = []
  const later = (value) => seen.push('later:' + value)
  api.onCall((value) => {
    seen.push(value)
    api.onCall(later)
  })
  api.initOnCall()
  api.initOnRequest()
  api.initOnBleChanged()
  const before = transport.count('bleStatusChanged')
  api.initOnBleChanged()
  assert.equal(transport.count('bleStatusChanged'), before)
  assert.equal(transport.count('request'), 1)
  const notify = (value) =>
    transport.emit('call', {
      contentType: MessagePayloadDataTypeOp.TEXT,
      payload: Buffer.from(value),
    })
  notify('one')
  notify('two')
  assert.deepEqual(seen, ['one', 'two', 'later:two'])
})
