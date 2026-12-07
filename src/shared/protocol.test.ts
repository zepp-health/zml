import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type {
  DecodedPayloadFrame,
  MessageBleLike,
  WireFrame,
} from './message.ts'
import { isPlainObject } from './utils.ts'

interface TestGlobals {
  __DEBUG__: boolean
  __$$R$$__?: ZosRequire
  messaging?: ZosMessagingGlobal
  getApp?: () => ZosAppRuntimeInstance | undefined
}

type MockPeerSocket = EventEmitter & ZosPeerSocket
type ReceiveCallback = (
  index: number,
  data: ArrayBuffer | ArrayBufferView,
  size: number,
) => void

function makeMockSocket(): MockPeerSocket {
  const socket = new EventEmitter() as MockPeerSocket
  socket.send = () => true
  socket.sendShake = () => {}
  return socket
}

const globals = globalThis as unknown as TestGlobals

globals.__DEBUG__ = false
const {
  MessageBuilder,
  MessageType,
  MessageFlag,
  HM_MESSAGE_PROTO_PAYLOAD,
  MessagePayloadType,
} = await import('./message.ts')
const { wrapperMessage } = await import('../core/common/message.ts')

test('device and companion exchange control frames and fragmented RPC in both directions', async () => {
  const socket = makeMockSocket()
  const deviceFrames: WireFrame[] = []
  const sideFrames: DecodedPayloadFrame[] = []
  let receive: ReceiveCallback | undefined
  let status: ((connected: boolean) => void) | undefined
  const ble: MessageBleLike = {
    connectStatus: () => true,
    addListener(fn) {
      assert.equal(status, undefined)
      status = fn
    },
    removeListener(fn) {
      assert.equal(fn, status)
      status = undefined
    },
    createConnect(fn) {
      receive = fn
    },
    disConnect() {
      receive = undefined
    },
    send(buffer, size) {
      assert.equal(size, buffer.byteLength)
      const frame = device.readBin(buffer)
      deviceFrames.push(frame)
      if (frame.type === MessageType.Shake) {
        deliver(MessageType.Shake, Buffer.from([1]))
      } else if (frame.type === MessageType.Data) {
        socket.emit('message', frame.payload)
      } else if (frame.type === MessageType.Close) {
        socket.emit('close')
      }
    },
  }
  const device = new MessageBuilder({ ble, appId: 101 })
  const watch = wrapperMessage(device)
  watch.connect()
  watch.connect()
  const runtime = globals.__$$R$$__
  delete globals.__$$R$$__
  globals.messaging = { peerSocket: socket }
  globals.getApp = () => ({ port2: 32 })
  const companion = new MessageBuilder()
  const side = wrapperMessage(companion)
  function deliver(type: number, payload: Buffer) {
    const frame = device.buildData(payload, { type, port2: 32 })
    receive?.(
      0,
      frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength) as ArrayBuffer,
      frame.byteLength,
    )
  }
  let closes = 0
  socket.sendClose = () => {
    closes++
    deliver(MessageType.Close, Buffer.from([0]))
  }
  socket.send = (data) => {
    sideFrames.push(companion.readPayload(data))
    deliver(MessageType.Data, Buffer.from(data))
    return true
  }
  try {
    const notifications: unknown[] = []
    let requestCount = 0
    watch.onRequest((req, res) => {
      requestCount++
      res(null, isPlainObject(req) ? req['params'] : undefined)
    })
    side.onRequest((req, res) => {
      requestCount++
      res(null, isPlainObject(req) ? req['params'] : undefined)
    })
    watch.onCall((event) =>
      notifications.push(isPlainObject(event) ? event['params'] : undefined),
    )
    side.onCall((event) =>
      notifications.push(isPlainObject(event) ? event['params'] : undefined),
    )
    side.start()
    const large = 'x'.repeat(2 * HM_MESSAGE_PROTO_PAYLOAD)
    assert.equal(
      await watch.request({ method: 'echo', params: large }, { timeout: 200 }),
      large,
    )
    assert.equal(
      await side.request({ method: 'echo', params: large }, { timeout: 200 }),
      large,
    )
    assert.equal(requestCount, 2)
    await watch.call({ method: 'event', params: 'from watch' })
    await side.call({ method: 'event', params: 'from companion' })
    assert.deepEqual(notifications, ['from watch', 'from companion'])
    assert.ok(deviceFrames.some((frame) => frame.type === MessageType.Shake))
    const payloads = deviceFrames
      .filter((frame) => frame.type === MessageType.Data)
      .map((frame) => device.readPayload(frame.payload))
    for (const frames of [payloads, sideFrames]) {
      for (const payloadType of [
        MessagePayloadType.Request,
        MessagePayloadType.Response,
      ]) {
        const segments = frames.filter(
          (frame) => frame.payloadType === payloadType,
        )
        assert.deepEqual(
          segments.map((s) => s.seqId),
          [0, 1, 2],
        )
        assert.equal(new Set(segments.map((s) => s.spanId)).size, 1)
      }
    }
    const oldReceive = receive
    side.stop()
    assert.equal(closes, 1)
    assert.equal(device.appSidePort, 0)
    watch.disConnect()
    assert.equal(status, undefined)
    assert.equal(socket.listenerCount('message'), 0)
    assert.equal(socket.listenerCount('close'), 0)
    assert.equal(socket.listenerCount('open'), 0)
    watch.connect()
    assert.notEqual(receive, oldReceive)
    oldReceive?.(0, new ArrayBuffer(1), 1)
    watch.disConnect()
    assert.ok(
      deviceFrames.some(
        (frame) =>
          frame.flag === MessageFlag.App && frame.type === MessageType.Close,
      ),
    )
  } finally {
    if (runtime !== undefined) globals.__$$R$$__ = runtime
    delete globals.messaging
  }
})

test('an explicitly rejected companion send stops further fragments and releases the request', async () => {
  const runtime = globals.__$$R$$__
  delete globals.__$$R$$__
  const socket = makeMockSocket()
  let sends = 0
  socket.send = () => ++sends !== 2
  globals.messaging = { peerSocket: socket }
  globals.getApp = () => ({ port2: 2 })
  try {
    const transport = new MessageBuilder()
    const side = wrapperMessage(transport)
    side.start()
    await assert.rejects(
      side.request('x'.repeat(3 * HM_MESSAGE_PROTO_PAYLOAD), { timeout: 300 }),
      /peerSocket.send failed/,
    )
    assert.equal(sends, 2)
    assert.equal(transport.getRequestCount(), 0)
    const pending = side.request('ping', { timeout: 300 })
    await Promise.resolve()
    socket.emit('close')
    await assert.rejects(pending, { code: 3 })
    socket.emit('open')
    await side.call('resumed')
    side.stop()
    assert.equal(socket.listenerCount('message'), 0)
  } finally {
    if (runtime !== undefined) globals.__$$R$$__ = runtime
    delete globals.messaging
  }
})
