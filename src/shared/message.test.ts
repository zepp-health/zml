import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type {
  DecodedPayloadFrame,
  ReplyPayloadOptions,
} from './message.ts'
import { isPlainObject } from './utils.ts'

interface TestGlobals {
  __DEBUG__: boolean
  __$$R$$__?: ZosRequire
  messaging?: ZosMessagingGlobal
  getApp?: () => ZosAppRuntimeInstance | undefined
}

type MockPeerSocket = EventEmitter & ZosPeerSocket

function makeMockSocket(send: (frame: ArrayBuffer) => boolean | void = () => {}): MockPeerSocket {
  const socket = new EventEmitter() as MockPeerSocket
  socket.send = send
  socket.sendShake = () => {}
  return socket
}

function makeFrame(
  partial: Partial<DecodedPayloadFrame> & { traceId: number },
): DecodedPayloadFrame {
  return {
    parentId: 0,
    spanId: 0,
    seqId: 0,
    totalLength: 0,
    payloadLength: 0,
    payloadType: 0,
    opCode: 0,
    contentType: 0,
    dataType: 0,
    timestamp1: 0,
    timestamp2: 0,
    timestamp3: 0,
    timestamp4: 0,
    timestamp5: 0,
    timestamp6: 0,
    timestamp7: 0,
    extra1: 0,
    extra2: 0,
    extra3: 0,
    payload: Buffer.alloc(0),
    ...partial,
  }
}

const globals = globalThis as unknown as TestGlobals

globals.__DEBUG__ = false
const {
  MessageBuilder,
  MessageError,
  MessageErrorCode,
  MessagePayloadDataTypeOp,
  MessagePayloadOpCode,
  MessagePayloadType,
} = await import('./message.ts')
const { wrapperMessage } = await import('../core/common/message.ts')

function device(send: () => boolean = () => true) {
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
    assert.ok(result.reason instanceof MessageError)
    assert.equal(result.reason.code, MessageErrorCode.BLE_CLOSE)
  }
  assert.equal(transport.getRequestCount(), 0)
  for (const traceId of ids) transport.emit('response', makeFrame({ traceId }))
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
  assert.ok(traceId !== undefined)
  transport.emit(
    'response',
    makeFrame({
      traceId,
      dataType: MessagePayloadDataTypeOp.TEXT,
      payload: Buffer.from('ok'),
    }),
  )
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
  const deviceRuntime = globals.__$$R$$__
  delete globals.__$$R$$__
  try {
    const socket = makeMockSocket()
    globals.messaging = { peerSocket: socket }
    globals.getApp = () => ({ port2: 42 })
    const transport = new MessageBuilder()
    const side = wrapperMessage(transport)
    const calls: unknown[] = []
    function onCall(data: unknown) {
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
    if (deviceRuntime !== undefined) globals.__$$R$$__ = deviceRuntime
    delete globals.messaging
  }
})

test('binary views and empty payloads round-trip through public call and request', async () => {
  const runtime = globals.__$$R$$__
  delete globals.__$$R$$__
  try {
    const socket = makeMockSocket((frame) => {
      socket.emit('message', frame)
    })
    globals.messaging = { peerSocket: socket }
    globals.getApp = () => ({ port2: 1 })
    const side = wrapperMessage(new MessageBuilder())
    const calls: unknown[] = []
    side
      .onCall((data) => calls.push(data))
      .onRequest((data, respond) => respond(null, data))
      .start()
    const bytes = Uint8Array.of(11, 22, 33, 44)
    const view = new DataView(bytes.buffer, 1, 2)
    await side.call(view)
    assert.ok(calls[0] instanceof ArrayBuffer)
    assert.deepEqual(new Uint8Array(calls[0]), bytes.slice(1, 3))
    assert.deepEqual(
      await side.request(view, { timeout: 100 }),
      Buffer.from([22, 33]),
    )
    assert.equal(await side.request('', { timeout: 100 }), '')
    const emptyReply = await side.request(new ArrayBuffer(0), { timeout: 100 })
    assert.ok(Buffer.isBuffer(emptyReply))
    assert.equal(emptyReply.length, 0)
    socket.send = () => {}
    side.stop()
  } finally {
    if (runtime !== undefined) globals.__$$R$$__ = runtime
    delete globals.messaging
  }
})

test('fragment sessions isolate spans, tolerate reordering and duplicates, and release partial messages on disconnect', () => {
  const transport = device()
  const read: string[] = []
  const errors: unknown[] = []
  transport.on('call', ({ payload }) => read.push(payload.toString()))
  transport.on('error', (error) => errors.push(error))
  const chunk = (spanId: number, seqId: number, value: string, last = false) =>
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
  let reply: ((opts: ReplyPayloadOptions) => void) | undefined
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
  reply?.({ data: 'late' })
})

test('RPC response uses the requested encoding and conveys errors on raw requests', async () => {
  const runtime = globals.__$$R$$__
  delete globals.__$$R$$__
  const socket = makeMockSocket((frame) => {
    socket.emit('message', frame)
  })
  globals.messaging = { peerSocket: socket }
  globals.getApp = () => ({ port2: 1 })
  const side = wrapperMessage(new MessageBuilder())
  try {
    side
      .onRequest((req, reply) => {
        const method = isPlainObject(req) ? req['method'] : undefined
        if (method === 'empty') return reply(null)
        if (method === 'text') return reply(null, 'ok')
        if (method === 'binary')
          return reply(null, Uint8Array.of(1, 2), { dataType: 'bin' })
        return reply({ message: 'unknown method' })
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
    const emptyReply = await side.request(
      { method: 'empty' },
      { dataType: 'empty', timeout: 100 },
    )
    assert.ok(Buffer.isBuffer(emptyReply))
    assert.equal(emptyReply.length, 0)
    for (const data of ['raw', Uint8Array.of(3), { method: 'unknown' }]) {
      await assert.rejects(side.request(data, { timeout: 100 }), {
        message: 'unknown method',
      })
    }
  } finally {
    side.stop()
    if (runtime !== undefined) globals.__$$R$$__ = runtime
    delete globals.messaging
  }
})

test('reinitializing message listeners and changing subscribers during dispatch do not duplicate delivery', () => {
  const transport = device()
  const api = wrapperMessage(transport)
  const seen: unknown[] = []
  const later = (value: unknown) => seen.push('later:' + String(value))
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
  const notify = (value: string) =>
    transport.emit(
      'call',
      makeFrame({
        traceId: 0,
        contentType: MessagePayloadDataTypeOp.TEXT,
        payload: Buffer.from(value),
      }),
    )
  notify('one')
  notify('two')
  assert.deepEqual(seen, ['one', 'two', 'later:two'])
})
