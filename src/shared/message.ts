import { Logger } from './logger.ts'
import { EventBus } from './event.ts'
import { Deferred, type DeferredObject } from './defer.ts'
import { nativeBle } from './ble.ts'
import { json2buf, buf2json, bin2hex, buf2str, str2buf } from './data.ts'
import { isZeppOS } from './platform.ts'
import { setTimeout, clearTimeout } from './setTimeout.ts'
import { Promise } from './promise.ts'
import { Buffer } from './buffer.ts'
import { isBinary, isPlainObject, type BinaryData } from './utils.ts'

export type MessageDataTypeName = 'empty' | 'json' | 'text' | 'bin'

export interface MessageSignal {
  reason?: unknown
  reject?: ((reason?: unknown) => void) | undefined
}

export interface MessageRequestOptions {
  timeout?: number | undefined
  contentType?: string | undefined
  dataType?: string | undefined
}

export interface WireFrame {
  flag: number
  version: number
  type: number
  port1: number
  port2: number
  appId: number
  extra: number
  payload: Buffer
}

export type WireFrameHeaderOverrides = Partial<Omit<WireFrame, 'payload'>>

export interface PayloadFrameInput {
  traceId: number
  spanId: number
  seqId: number
  totalLength: number
  type: number
  opCode: number
  contentType: number
  dataType: number
  payload: Buffer
}

export interface DecodedPayloadFrame {
  traceId: number
  parentId: number
  spanId: number
  seqId: number
  totalLength: number
  payloadLength: number
  payloadType: number
  opCode: number
  contentType: number
  dataType: number
  timestamp1: number
  timestamp2: number
  timestamp3: number
  timestamp4: number
  timestamp5: number
  timestamp6: number
  timestamp7: number
  extra1: number
  extra2: number
  extra3: number
  payload: Buffer
}

export interface ReplyPayloadOptions {
  data?: unknown
  dataType?: string | undefined
}

export interface RequestEventContext {
  request: DecodedPayloadFrame
  response: (opts: ReplyPayloadOptions) => void
}

export interface MessageBuilderEvents {
  [event: string]: unknown[]
  message: [payload: BinaryData]
  bleStatusChanged: [status: boolean]
  error: [error: unknown]
  raw: [bin: BinaryData]
  'shake:response': [data: WireFrame]
  read: [data: WireFrame]
  log: [payload: Buffer]
  request: [ctx: RequestEventContext]
  response: [message: DecodedPayloadFrame]
  call: [message: DecodedPayloadFrame]
  data: [message: DecodedPayloadFrame]
}

export interface MessageBleLike {
  connectStatus(): boolean
  addListener(cb: (status: boolean) => void): void
  removeListener?(cb: (status: boolean) => void): void
  createConnect?(
    cb: (
      index: number,
      data: ArrayBuffer | ArrayBufferView,
      size: number,
    ) => void,
  ): void
  disConnect?(): void
  send(buf: ArrayBuffer, size: number): boolean | number | void
}

export interface MessageBuilderOptions {
  appId?: number | undefined
  appDevicePort?: number | undefined
  appSidePort?: number | undefined
  ble?: MessageBleLike | null | undefined
}

interface SessionEntry {
  traceId: number
  payloadType: number
  totalLength: number
  contentType: number
  dataType: number
  parts: Map<number, Buffer>
  bytes: number
  last: DecodedPayloadFrame | null
  maxSeq: number
  timer: ReturnType<typeof setTimeout> | undefined
}

interface PendingHandler {
  handler: (frame: DecodedPayloadFrame) => void
  task: DeferredObject<unknown>
}

interface SendHmProtocolParams {
  requestId?: number | undefined
  dataBin: Buffer
  type: number
  contentType: number
  dataType: number
}

interface SendJsonParams {
  requestId?: number | undefined
  json: unknown
  type?: number | undefined
  contentType: number
  dataType: number
}

interface SendBufParams {
  requestId?: number | undefined
  buf: unknown
  type?: number | undefined
  contentType: number
  dataType: number
}

interface SendTextParams {
  requestId?: number | undefined
  text: string
  type?: number | undefined
  contentType: number
  dataType: number
}

interface ResponseParams {
  requestId: number
  contentType: number
  dataType: number
  data?: unknown
}

const logger = isZeppOS()
  ? Logger?.getLogger('device-message')
  : Logger?.getLogger('side-message')

const DEBUG = __DEBUG__

export const MESSAGE_SIZE = 3600
export const MESSAGE_HEADER = 16
export const MESSAGE_PAYLOAD = MESSAGE_SIZE - MESSAGE_HEADER
export const HM_MESSAGE_PROTO_HEADER = 66
export const HM_MESSAGE_PROTO_PAYLOAD =
  MESSAGE_PAYLOAD - HM_MESSAGE_PROTO_HEADER

export const MessageFlag = {
  Runtime: 0x0,
  App: 0x1,
} as const

export const MessageType = {
  Shake: 0x1,
  Close: 0x2,
  Heart: 0x3,
  Data: 0x4,
  DataWithSystemTool: 0x5,
  Log: 0x6,
} as const

export const MessageRuntimeType = {
  Invoke: 0x1,
} as const

export const MessageVersion = {
  Version1: 0x1,
} as const

export const MessagePayloadType = {
  Request: 0x1,
  Response: 0x2,
  Notify: 0x3,
} as const

export const DataType = {
  empty: 'empty',
  json: 'json',
  text: 'text',
  bin: 'bin',
} as const

export const MessagePayloadDataTypeOp = {
  EMPTY: 0x0,
  TEXT: 0x1,
  JSON: 0x2,
  BIN: 0x3,
} as const

export function getDataType(type: string): number {
  switch (type.toLowerCase()) {
    case DataType.json:
      return MessagePayloadDataTypeOp.JSON
    case DataType.text:
      return MessagePayloadDataTypeOp.TEXT
    case DataType.bin:
      return MessagePayloadDataTypeOp.BIN
    case DataType.empty:
      return MessagePayloadDataTypeOp.EMPTY
    default:
      return MessagePayloadDataTypeOp.BIN
  }
}

// 中续，结束
export const MessagePayloadOpCode = {
  Continued: 0x0,
  Finished: 0x1,
} as const

let traceId = 10000
export function genTraceId(): number {
  const r = traceId
  traceId = (traceId + 1) >>> 0
  DEBUG && logger?.debug('get requestId %d', r)
  return r
}

let spanId = 1000
export function genSpanId(): number {
  const id = spanId
  spanId = (spanId + 1) >>> 0
  return id
}

function wireBytes(buf: Buffer | ArrayBufferView): ArrayBuffer {
  return (
    buf.byteOffset === 0 && buf.byteLength === buf.buffer.byteLength
      ? buf.buffer
      : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  ) as ArrayBuffer
}

function toArrayBuffer(input: BinaryData): ArrayBuffer {
  if (input instanceof ArrayBuffer) return input
  return wireBytes(input)
}

function toBuffer(input: unknown): Buffer {
  if (Buffer.isBuffer(input)) return input
  if (ArrayBuffer.isView(input)) {
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength)
  }
  if (input instanceof ArrayBuffer) return Buffer.from(input)
  if (typeof input === 'string') return Buffer.from(input)
  if (Array.isArray(input)) return Buffer.from(input as number[])
  throw new TypeError('Unsupported buffer payload')
}

export function getTimestamp(t: number = Date.now()): number {
  return t % 10000000
}

const REQUEST_TIMEOUT = 60000

class SessionMgr {
  sessions: Map<string, SessionEntry>

  constructor() {
    this.sessions = new Map()
  }

  accept(frame: DecodedPayloadFrame): DecodedPayloadFrame | undefined {
    const {
      traceId,
      payloadType,
      spanId,
      seqId,
      totalLength,
      payloadLength,
      opCode,
    } = frame
    const key = `${traceId}:${payloadType}:${spanId}`
    let session = this.sessions.get(key)
    const finished = opCode === MessagePayloadOpCode.Finished
    if (
      (!finished && opCode !== MessagePayloadOpCode.Continued) ||
      payloadLength !== frame.payload.byteLength ||
      payloadLength > totalLength ||
      (totalLength === 0
        ? !finished || seqId !== 0
        : !payloadLength || seqId >= totalLength) ||
      (session &&
        (session.totalLength !== totalLength ||
          session.contentType !== frame.contentType ||
          session.dataType !== frame.dataType))
    ) {
      this.drop(key)
      throw new Error('Inconsistent message fragment')
    }
    if (!session && finished && seqId === 0) {
      if (payloadLength !== totalLength) throw new Error('Incomplete message')
      return frame
    }
    if (!session) {
      session = {
        traceId,
        payloadType,
        totalLength,
        contentType: frame.contentType,
        dataType: frame.dataType,
        parts: new Map(),
        bytes: 0,
        last: null,
        maxSeq: -1,
        timer: undefined,
      }
      this.sessions.set(key, session)
    }

    if (
      (session.last &&
        (seqId > session.last.seqId ||
          (finished && seqId !== session.last.seqId))) ||
      (finished && seqId < session.maxSeq)
    ) {
      this.drop(key)
      throw new Error('Invalid final fragment')
    }
    const previous = session.parts.get(seqId)
    if (previous) {
      if (
        finished !== (session.last?.seqId === seqId) ||
        previous.byteLength !== payloadLength ||
        previous.some((byte: number, i: number) => byte !== frame.payload[i])
      ) {
        this.drop(key)
        throw new Error('Conflicting fragment operation')
      }
      return undefined
    }
    session.parts.set(seqId, frame.payload)
    session.maxSeq = Math.max(session.maxSeq, seqId)
    session.bytes += payloadLength
    if (finished) session.last = frame

    const complete =
      session.last !== null && session.parts.size === session.last.seqId + 1
    if (
      session.bytes > totalLength ||
      (complete && session.bytes !== totalLength)
    ) {
      this.drop(key)
      throw new Error('Inconsistent message length')
    }
    if (complete && session.last) {
      const last = session.last
      this.drop(key)
      const parts: Buffer[] = []
      for (let i = 0; i < session.parts.size; i++) {
        const part = session.parts.get(i)
        if (part) parts.push(part)
      }
      return {
        ...last,
        payload: Buffer.concat(parts),
        payloadLength: totalLength,
      }
    }
    if (session.timer !== undefined) clearTimeout(session.timer)
    session.timer = setTimeout(() => this.drop(key), REQUEST_TIMEOUT)
    return undefined
  }

  drop(key: string): void {
    const session = this.sessions.get(key)
    if (session?.timer !== undefined) clearTimeout(session.timer)
    this.sessions.delete(key)
  }

  dropResponse(traceId: number): void {
    for (const [key, session] of this.sessions) {
      if (
        session.traceId === traceId &&
        session.payloadType === MessagePayloadType.Response
      )
        this.drop(key)
    }
  }

  clear(): void {
    for (const key of this.sessions.keys()) this.drop(key)
  }
}

export const MessageErrorCode = {
  SUCCESS: 0,
  SHAKE_TIME_OUT: 1,
  BLE_CLOSE: 2,
  APP_CLOSE: 3,
  REQUEST_TIME_OUT: 4,
} as const

export const MessageShakeTimeOut = 5000

export class MessageError extends Error {
  code: number
  reason: string

  constructor(code: number, message: string) {
    super(message)
    this.code = code
    this.reason = message
  }
}

export const ShakeStatus = {
  start: 1,
  pending: 2,
  success: 3,
  failure: 4,
} as const

export class MessageBuilder extends EventBus<MessageBuilderEvents> {
  isDevice: boolean
  isSide: boolean
  appId: number
  appDevicePort: number
  appSidePort: number
  ble: MessageBleLike | null | undefined
  sendMsg: (buf: Buffer | ArrayBufferView, debug?: boolean) => void
  chunkSize: number
  handlers: Map<number, PendingHandler>
  lastCancellation: unknown
  shakeTask: DeferredObject<void> | null
  waitingShakePromise: Promise<void> | null
  shakeStatus: number
  shakeTimer: ReturnType<typeof setTimeout> | 0
  connection: number
  sessionMgr: SessionMgr
  onDeviceMessage: (message: BinaryData) => void
  onBleStatus: ((status: boolean) => void) | null
  deviceConnected: object | false
  peerSocket: ZosPeerSocket | null
  peerListener: ((message: unknown) => void) | null
  peerClose: (() => void) | null
  peerOpen: (() => void) | null

  constructor(
    {
      appId = 0,
      appDevicePort = 20,
      appSidePort = 0,
      ble = isZeppOS() ? nativeBle : undefined,
    }: MessageBuilderOptions = {
      appId: 0,
      appDevicePort: 20,
      appSidePort: 0,
      ble: isZeppOS() ? nativeBle : undefined,
    },
  ) {
    super()
    this.isDevice = isZeppOS()
    this.isSide = !this.isDevice

    this.appId = appId
    this.appDevicePort = appDevicePort
    this.appSidePort = appSidePort
    this.ble = ble
    this.sendMsg = this.getSafeSend()
    this.chunkSize = MESSAGE_PAYLOAD
    this.handlers = new Map()
    this.lastCancellation = null

    this.shakeTask = null
    this.waitingShakePromise = null
    this.shakeStatus = ShakeStatus.start
    this.shakeTimer = 0

    this.connection = 0
    this.sessionMgr = new SessionMgr()

    this.deviceConnected = false
    this.onBleStatus = null
    this.peerSocket = null
    this.peerListener = null
    this.peerClose = null
    this.peerOpen = null

    // 控制 response 的响应
    this.on('response', (resp) => {
      this.onResponse(resp)
    })

    this.onDeviceMessage = (message) => this.onMessage(message)

    this.on('bleStatusChanged', (status) => {
      DEBUG && logger?.debug('ble change to=>', status)

      if (!status) {
        logger?.error('ble disconnect')
        this.resetConnection(
          new MessageError(MessageErrorCode.BLE_CLOSE, 'ble disconnect'),
        )
      }
    })
  }

  fork(timeout = MessageShakeTimeOut): Promise<void> {
    if (this.shakeStatus === ShakeStatus.pending && this.waitingShakePromise) {
      return this.waitingShakePromise
    }

    this.shakeTask = Deferred<void>()
    const promise = this.shakeTask.promise
    this.waitingShakePromise = promise
    this.shakeStatus = ShakeStatus.start
    this.clearShakeTimer()

    this.shakeTimer = setTimeout(() => {
      this.shakeTimer = 0
      this.shakeStatus = ShakeStatus.failure
      this.shakeTask?.reject(
        new MessageError(MessageErrorCode.SHAKE_TIME_OUT, 'shake timeout'),
      )
    }, timeout)

    try {
      this.errorIfBleDisconnect()
      this.shakeStatus = ShakeStatus.pending
      this.sendShake()
    } catch (error) {
      this.clearShakeTimer()
      this.shakeStatus = ShakeStatus.failure
      this.shakeTask?.reject(error)
    }

    return promise
  }

  clearShakeTimer(): void {
    if (this.shakeTimer) {
      clearTimeout(this.shakeTimer)
    }

    this.shakeTimer = 0
  }

  getMessageSize(): number {
    return MESSAGE_SIZE
  }

  getMessagePayloadSize(): number {
    return MESSAGE_PAYLOAD
  }

  getMessageHeaderSize(): number {
    return MESSAGE_HEADER
  }

  buf2Json(buf: Buffer): unknown {
    return buf2json(buf)
  }

  json2Buf(json: unknown): Buffer {
    return json2buf(json)
  }

  now(t: number = Date.now()): number {
    return getTimestamp(t)
  }

  connect(cb?: (builder: MessageBuilder) => void): void {
    if (!this.deviceConnected) {
      const registration = {}
      this.deviceConnected = registration
      this.on('message', this.onDeviceMessage)
      this.onBleStatus = (status: boolean) => {
        if (this.deviceConnected === registration)
          this.emit('bleStatusChanged', status)
      }
      this.ble?.addListener(this.onBleStatus)
      this.ble?.createConnect?.((_index, data, size) => {
        if (this.deviceConnected !== registration) return
        const bytes = ArrayBuffer.isView(data)
          ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
          : new Uint8Array(data)
        const frame: BinaryData =
          typeof size === 'number' && size < data.byteLength
            ? bytes.subarray(0, size)
            : data
        this.onFragmentData(frame)
      })
    }

    cb && cb(this)
  }

  disConnect(cb?: (builder: MessageBuilder) => void): void {
    DEBUG && logger?.debug('app ble disconnect')
    const connected = Boolean(this.deviceConnected || this.peerSocket)
    try {
      if (connected) this.sendClose()
    } finally {
      this.resetConnection()
      if (this.deviceConnected) {
        this.deviceConnected = false
        this.off('message', this.onDeviceMessage)
        try {
          if (this.onBleStatus) this.ble?.removeListener?.(this.onBleStatus)
        } finally {
          this.onBleStatus = null
          this.ble?.disConnect?.()
        }
      }
      if (this.peerSocket) {
        if (this.peerListener)
          this.peerSocket.removeListener('message', this.peerListener)
        if (this.peerClose)
          this.peerSocket.removeListener('close', this.peerClose)
        if (this.peerOpen) this.peerSocket.removeListener('open', this.peerOpen)
        this.peerSocket = null
        this.peerListener = null
        this.peerClose = null
        this.peerOpen = null
      }
    }
    cb && cb(this)
  }

  listen(cb?: (builder: MessageBuilder) => void): void {
    this.appSidePort = getApp()?.port2 ?? 0
    if (!this.peerSocket) {
      this.peerSocket = messaging.peerSocket
      this.peerListener = (message: unknown) => {
        if (!isBinary(message)) return
        DEBUG &&
          logger?.warn(
            '[RAW] [R] receive size=>%d bin=>%s',
            message.byteLength,
            bin2hex(toArrayBuffer(message)),
          )
        this.onMessage(message)
      }
      this.peerClose = () => this.resetConnection()
      this.peerOpen = () => {
        this.waitingShakePromise = Promise.resolve()
      }
      this.peerSocket.addListener('message', this.peerListener)
      this.peerSocket.addListener('close', this.peerClose)
      this.peerSocket.addListener('open', this.peerOpen)
    }

    this.waitingShakePromise = Promise.resolve()
    cb && cb(this)
  }

  buildBin(data: WireFrame): Buffer {
    if (data.payload.byteLength > this.chunkSize) {
      throw new Error(
        `${data.payload.byteLength} greater than max size of ${this.chunkSize}`,
      )
    }

    const size = this.getMessageHeaderSize() + data.payload.byteLength
    const buf = Buffer.alloc(size)
    let offset = 0

    buf.writeUInt8(data.flag, offset)
    offset += 1

    buf.writeUInt8(data.version, offset)
    offset += 1

    buf.writeUInt16LE(data.type, offset)
    offset += 2

    buf.writeUInt16LE(data.port1, offset)
    offset += 2

    buf.writeUInt16LE(data.port2, offset)
    offset += 2

    buf.writeUInt32LE(data.appId, offset)
    offset += 4

    buf.writeUInt32LE(data.extra, offset)
    offset += 4

    buf.fill(data.payload, offset, data.payload.byteLength + offset)

    return buf
  }

  buildShake(): Buffer {
    return this.buildBin({
      flag: MessageFlag.App,
      version: MessageVersion.Version1,
      type: MessageType.Shake,
      port1: this.appDevicePort,
      port2: this.appSidePort,
      appId: this.appId,
      extra: 0,
      payload: Buffer.from([this.appId]),
    })
  }

  sendShake(): void {
    logger?.info('shake send')
    if (this.isSide) {
      ;(this.peerSocket || messaging.peerSocket).sendShake()
      return
    }
    const shake = this.buildShake()
    this.sendMsg(shake)
  }

  buildClose(): Buffer {
    return this.buildBin({
      flag: MessageFlag.App,
      version: MessageVersion.Version1,
      type: MessageType.Close,
      port1: this.appDevicePort,
      port2: this.appSidePort,
      appId: this.appId,
      extra: 0,
      payload: Buffer.from([this.appId]),
    })
  }

  sendClose(): void {
    DEBUG && logger?.info('close send')
    if (this.isSide) {
      ;(this.peerSocket || messaging.peerSocket).sendClose?.()
      return
    }
    const close = this.buildClose()
    this.sendMsg(close)
  }

  readBin(arrayBuf: BinaryData): WireFrame {
    const buf = toBuffer(arrayBuf)
    let offset = 0

    const flag = buf.readUInt8(offset)
    offset += 1

    const version = buf.readUInt8(offset)
    offset += 1

    const type = buf.readUInt16LE(offset)
    offset += 2

    const port1 = buf.readUInt16LE(offset)
    offset += 2

    const port2 = buf.readUInt16LE(offset)
    offset += 2

    const appId = buf.readUInt32LE(offset)
    offset += 4

    const extra = buf.readUInt32LE(offset)
    offset += 4

    const payload = buf.subarray(offset)

    return {
      flag,
      version,
      type,
      port1,
      port2,
      appId,
      extra,
      payload,
    }
  }

  // opts 覆盖头部选项
  buildData(payload: Buffer, opts: WireFrameHeaderOverrides = {}): Buffer {
    return this.buildBin({
      flag: MessageFlag.App,
      version: MessageVersion.Version1,
      type: MessageType.Data,
      port1: this.appDevicePort,
      port2: this.appSidePort,
      appId: this.appId,
      extra: 0,
      ...opts,
      payload,
    })
  }

  sendBin(buf: Buffer | ArrayBufferView, debug = DEBUG): void {
    // ble 发送消息
    debug &&
      logger?.warn(
        '[RAW] [S] send size=%d bin=%s',
        buf.byteLength,
        bin2hex(wireBytes(buf)),
      )
    if (!this.ble) {
      throw Error('send message error')
    }
    const result = this.ble.send(wireBytes(buf), buf.byteLength)

    if (result === false || (typeof result === 'number' && result < 0)) {
      throw Error('send message error')
    }
  }

  sendBinBySide(buf: Buffer | ArrayBufferView, debug = DEBUG): void {
    // side 发送消息
    debug &&
      logger?.warn(
        '[RAW] [S] send size=%d bin=%s',
        buf.byteLength,
        bin2hex(wireBytes(buf)),
      )
    if (
      (this.peerSocket || messaging.peerSocket).send(wireBytes(buf)) === false
    )
      throw new Error('peerSocket.send failed')
  }

  // 通用获取逻辑
  getSafeSend(): (buf: Buffer | ArrayBufferView, debug?: boolean) => void {
    if (this.isDevice) {
      return this.sendBin.bind(this)
    } else {
      return this.sendBinBySide.bind(this)
    }
  }

  // 大数据的复杂头部分包协议
  sendHmProtocol(
    { requestId, dataBin, type, contentType, dataType }: SendHmProtocolParams,
    { messageType = MessageType.Data }: { messageType?: number } = {},
  ): void {
    const totalLength = dataBin.byteLength
    const traceId = requestId ?? genTraceId()
    const spanId = genSpanId()
    const count = Math.max(1, Math.ceil(totalLength / HM_MESSAGE_PROTO_PAYLOAD))
    const connection = this.connection
    for (let seqId = 0; seqId < count; seqId++) {
      if (connection !== this.connection) throw this.lastCancellation
      this.errorIfBleDisconnect()
      const offset = seqId * HM_MESSAGE_PROTO_PAYLOAD
      this.sendDataWithSession(
        {
          traceId,
          spanId,
          seqId,
          totalLength,
          type,
          contentType,
          dataType,
          payload: dataBin.subarray(offset, offset + HM_MESSAGE_PROTO_PAYLOAD),
          opCode:
            seqId + 1 === count
              ? MessagePayloadOpCode.Finished
              : MessagePayloadOpCode.Continued,
        },
        { messageType },
      )
    }
  }

  sendJson({
    requestId,
    json,
    type = MessagePayloadType.Request,
    contentType,
    dataType,
  }: SendJsonParams): void {
    const packageBin = json2buf(json)
    const traceId = requestId ?? genTraceId()

    this.sendHmProtocol({
      requestId: traceId,
      dataBin: packageBin,
      type,
      contentType,
      dataType,
    })
  }

  sendBuf({
    requestId,
    buf,
    type = MessagePayloadType.Request,
    contentType,
    dataType,
  }: SendBufParams): void {
    const dataBin = toBuffer(buf)
    const traceId = requestId ?? genTraceId()

    this.sendHmProtocol({
      requestId: traceId,
      dataBin,
      type,
      contentType,
      dataType,
    })
  }

  sendText({
    requestId,
    text,
    type = MessagePayloadType.Request,
    contentType,
    dataType,
  }: SendTextParams): void {
    const packageBin = str2buf(text)
    const traceId = requestId ?? genTraceId()

    this.sendHmProtocol({
      requestId: traceId,
      dataBin: packageBin,
      type,
      contentType,
      dataType,
    })
  }

  sendDataWithSession(
    {
      traceId,
      spanId,
      seqId,
      payload,
      type,
      opCode,
      totalLength,
      contentType,
      dataType,
    }: PayloadFrameInput,
    { messageType }: { messageType?: number },
  ): void {
    const payloadBin = this.buildPayload({
      traceId,
      spanId,
      seqId,
      totalLength,
      type,
      opCode,
      payload,
      contentType,
      dataType,
    })

    const data = this.isDevice
      ? this.buildData(
          payloadBin,
          messageType !== undefined ? { type: messageType } : {},
        )
      : payloadBin

    this.sendMsg(data)
  }

  buildPayload(data: PayloadFrameInput): Buffer {
    const size = HM_MESSAGE_PROTO_HEADER + data.payload.byteLength
    const buf = Buffer.alloc(size)
    let offset = 0

    // header
    // traceId
    buf.writeUInt32LE(data.traceId, offset)
    offset += 4

    // parentId
    buf.writeUInt32LE(0, offset)
    offset += 4

    // spanId
    buf.writeUInt32LE(data.spanId, offset)
    offset += 4

    // seqId // 顺序 id,消息部分顺序序列号
    buf.writeUInt32LE(data.seqId, offset)
    offset += 4

    // message total length
    buf.writeUInt32LE(data.totalLength, offset)
    offset += 4

    // payload length 当前
    buf.writeUInt32LE(data.payload.byteLength, offset)
    offset += 4

    // payload type
    buf.writeUInt8(data.type, offset)
    offset += 1

    // opCode
    buf.writeUInt8(data.opCode, offset)
    offset += 1

    // timestamp1
    buf.writeUInt32LE(this.now(), offset)
    offset += 4

    // timestamp2
    buf.writeUInt32LE(0, offset)
    offset += 4

    // timestamp3
    buf.writeUInt32LE(0, offset)
    offset += 4

    // timestamp4
    buf.writeUInt32LE(0, offset)
    offset += 4

    // timestamp5
    buf.writeUInt32LE(0, offset)
    offset += 4

    // timestamp6
    buf.writeUInt32LE(0, offset)
    offset += 4

    // timestamp7
    buf.writeUInt32LE(0, offset)
    offset += 4

    // request content data type
    buf.writeUInt8(data.contentType, offset)
    offset += 1

    // response data type
    buf.writeUInt8(data.dataType, offset)
    offset += 1

    buf.writeUInt16LE(0, offset)
    offset += 2

    // extra1
    buf.writeUInt32LE(0, offset)
    offset += 4

    // extra2
    buf.writeUInt32LE(0, offset)
    offset += 4

    // payload
    buf.fill(data.payload, offset, data.payload.byteLength + offset)

    return buf
  }

  readPayload(arrayBuf: BinaryData): DecodedPayloadFrame {
    const buf = toBuffer(arrayBuf)
    let offset = 0

    const traceId = buf.readUInt32LE(offset)
    offset += 4

    const parentId = buf.readUInt32LE(offset)
    offset += 4

    const spanId = buf.readUInt32LE(offset)
    offset += 4

    const seqId = buf.readUInt32LE(offset)
    offset += 4

    const totalLength = buf.readUInt32LE(offset)
    offset += 4

    const payloadLength = buf.readUInt32LE(offset)
    offset += 4

    const payloadType = buf.readUInt8(offset)
    offset += 1

    const opCode = buf.readUInt8(offset)
    offset += 1

    const timestamp1 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp2 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp3 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp4 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp5 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp6 = buf.readUInt32LE(offset)
    offset += 4

    const timestamp7 = buf.readUInt32LE(offset)
    offset += 4

    // request data type
    const contentType = buf.readUInt8(offset)
    offset += 1

    // response data type
    const dataType = buf.readUInt8(offset)
    offset += 1

    const extra1 = buf.readUInt16LE(offset)
    offset += 2

    const extra2 = buf.readUInt32LE(offset)
    offset += 4

    const extra3 = buf.readUInt32LE(offset)
    offset += 4

    const payload = buf.subarray(offset)

    return {
      traceId,
      parentId,
      spanId,
      seqId,
      totalLength,
      payloadLength,
      payloadType,
      opCode,
      contentType,
      dataType,
      timestamp1,
      timestamp2,
      timestamp3,
      timestamp4,
      timestamp5,
      timestamp6,
      timestamp7,
      extra1,
      extra2,
      extra3,
      payload,
    }
  }

  onFragmentData(bin: BinaryData): void {
    if (bin.byteLength < MESSAGE_HEADER) {
      this.emit('error', new Error('Incomplete message header'))
      return
    }
    const data = this.readBin(bin)
    if (
      data.flag === MessageFlag.App &&
      (data.type === MessageType.Shake ||
        data.type === MessageType.Data ||
        data.type === MessageType.Close) &&
      (data.appId !== this.appId ||
        data.port1 !== this.appDevicePort ||
        (data.type !== MessageType.Shake && data.port2 !== this.appSidePort))
    )
      return
    this.emit('raw', bin)

    DEBUG && logger?.debug('receive data=>', JSON.stringify(data))
    if (data.flag === MessageFlag.App && data.type === MessageType.Shake) {
      if (this.shakeStatus !== ShakeStatus.pending) return
      if (!data.port2) return
      if (this.appSidePort && this.appSidePort !== data.port2) {
        this.connection++
        this.sessionMgr.clear()
        for (const { task } of this.handlers.values())
          task.reject(
            new MessageError(MessageErrorCode.APP_CLOSE, 'peer restarted'),
          )
        this.handlers.clear()
      }
      this.appSidePort = data.port2
      logger?.info('shake success appSidePort=>', data.port2)
      this.clearShakeTimer()
      this.shakeTask?.resolve()
      this.shakeStatus = ShakeStatus.success
      this.emit('shake:response', data)
    } else if (
      data.flag === MessageFlag.App &&
      data.type === MessageType.Data
    ) {
      this.emit('message', data.payload)
      this.emit('read', data)
    } else if (
      data.flag === MessageFlag.App &&
      data.type === MessageType.DataWithSystemTool
    ) {
      this.emit('message', data.payload)
      this.emit('read', data)
    } else if (data.flag === MessageFlag.App && data.type === MessageType.Log) {
      this.emit('log', data.payload)
    } else if (data.flag === MessageFlag.Runtime) {
      DEBUG &&
        logger?.debug('receive runtime => flag %d type %d', data.flag, data.type)
    } else if (
      data.flag === MessageFlag.App &&
      data.type === MessageType.Close
    ) {
      this.resetConnection()
      DEBUG && logger?.debug('receive close =>', this.appSidePort)
    } else {
      DEBUG &&
        logger?.error('error appSidePort=>%d data=>%j', this.appSidePort, data)
    }
  }

  errorIfBleDisconnect(): void {
    if (!this.isDevice) {
      return
    }

    const isBleConnected = this.ble?.connectStatus()
    DEBUG && logger?.debug('isBleConnected=>', isBleConnected)

    if (!isBleConnected) {
      throw new MessageError(MessageErrorCode.BLE_CLOSE, 'ble disconnect')
    }
  }

  errorIfSideServiceDisconnect(): void {
    if (!this.isDevice) {
      return
    }

    if (!this.appSidePort) {
      throw new MessageError(
        MessageErrorCode.APP_CLOSE,
        'side service is not running',
      )
    }
  }

  getRequestCount(): number {
    return this.handlers.size
  }

  resetConnection(error?: unknown): void {
    this.connection++
    this.cancelRequests(error)
    this.sessionMgr.clear()
    this.appSidePort = 0
    this.waitingShakePromise = null
    this.shakeTask = null
    this.shakeStatus = ShakeStatus.start
  }

  cancelRequests(
    error: unknown = new MessageError(
      MessageErrorCode.APP_CLOSE,
      'connection closed',
    ),
  ): void {
    this.lastCancellation = error
    if (this.shakeStatus === ShakeStatus.pending) {
      this.clearShakeTimer()
      this.shakeStatus = ShakeStatus.failure
      this.shakeTask?.reject(error)
    }
    for (const { task } of this.handlers.values()) {
      task.reject(error)
    }
    this.handlers.clear()
  }

  onResponse(fullPayload: DecodedPayloadFrame): void {
    const pending = this.handlers.get(fullPayload.traceId)
    if (!pending) return
    try {
      pending.handler(fullPayload)
    } catch (error) {
      pending.task.reject(error)
    }
  }

  onMessage(messagePayload: BinaryData): void {
    let message: DecodedPayloadFrame | undefined
    try {
      const frame = this.readPayload(messagePayload)
      if (
        frame.payloadType === MessagePayloadType.Response &&
        !this.handlers.has(frame.traceId)
      )
        return
      message = this.sessionMgr.accept(frame)
    } catch (error) {
      logger?.error(
        'Dropped invalid message: %s',
        error instanceof Error ? error.message : String(error),
      )
      this.emit('error', error)
      return
    }
    if (!message) return
    if (message.payloadType === MessagePayloadType.Request) {
      const { traceId, contentType, dataType: defaultType } = message
      const connection = this.connection
      let replied = false
      this.emit('request', {
        request: message,
        response: ({ data, dataType }: ReplyPayloadOptions) => {
          if (replied || connection !== this.connection) return
          replied = true
          this.response({
            requestId: traceId,
            contentType,
            dataType:
              dataType === undefined ? defaultType : getDataType(dataType),
            data,
          })
        },
      })
    } else if (message.payloadType === MessagePayloadType.Response) {
      this.emit('response', message)
    } else if (message.payloadType === MessagePayloadType.Notify) {
      this.emit('call', message)
    }
    this.emit('data', message)
  }

  afterHandshake<T>(send: () => T | Promise<T>): Promise<T> {
    if (!this.waitingShakePromise) {
      return Promise.reject(
        new MessageError(MessageErrorCode.APP_CLOSE, 'connection is not ready'),
      )
    }
    const lastCancellation = this.lastCancellation
    return this.waitingShakePromise.then(() => {
      if (this.lastCancellation !== lastCancellation)
        throw this.lastCancellation
      return send()
    })
  }

  /**
   * 发送请求
   * @param data 传输的数据
   * @param opts 请求选项
   */
  request(
    data: unknown,
    opts: MessageRequestOptions = {},
    signal?: MessageSignal,
  ): Promise<unknown> {
    const requestTask = (): Promise<unknown> => {
      if (signal?.reason) throw signal.reason
      this.errorIfBleDisconnect()
      this.errorIfSideServiceDisconnect()

      let defaultContentType: MessageDataTypeName = DataType.bin

      if (typeof data === 'string') {
        defaultContentType = DataType.text
      } else if (isPlainObject(data)) {
        defaultContentType = DataType.json
      }

      const timeout = opts.timeout ?? REQUEST_TIMEOUT
      const contentType = opts.contentType ?? defaultContentType
      const dataType = opts.dataType ?? defaultContentType
      const requestId = genTraceId()

      const requestPromiseTask = Deferred<unknown>()
      if (signal) signal.reject = requestPromiseTask.reject

      let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        timer = null

        requestPromiseTask.reject(
          new MessageError(
            MessageErrorCode.REQUEST_TIME_OUT,
            `request id=${requestId} timeout in ${timeout}ms`,
          ),
        )
      }, timeout)

      const cancelTimer = () => {
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
      }

      const transact = ({
        traceId,
        payload,
        dataType: responseDataType,
      }: DecodedPayloadFrame) => {
        this.errorIfBleDisconnect()
        this.errorIfSideServiceDisconnect()

        DEBUG &&
          logger?.debug(
            'traceId=>%d payload=>%s',
            traceId,
            payload.toString('hex'),
          )

        let result: unknown
        switch (responseDataType) {
          case MessagePayloadDataTypeOp.TEXT:
            result = buf2str(payload)
            break
          case MessagePayloadDataTypeOp.BIN:
            result = payload
            break
          case MessagePayloadDataTypeOp.JSON:
            result = buf2json(payload)
            break
          default: // buf
            result = payload
            break
        }

        logger?.info('response id=>%d', requestId)

        requestPromiseTask.resolve(result)
      }

      this.handlers.set(requestId, {
        handler: transact,
        task: requestPromiseTask,
      })

      logger?.info('request id=%d', requestId)
      try {
        if (isBinary(data)) {
          this.sendBuf({
            requestId,
            buf: data,
            type: MessagePayloadType.Request,
            contentType: MessagePayloadDataTypeOp.BIN,
            dataType: getDataType(dataType),
          })
        } else if (
          getDataType(contentType) === MessagePayloadDataTypeOp.JSON
        ) {
          this.sendJson({
            requestId,
            json: data,
            type: MessagePayloadType.Request,
            contentType: MessagePayloadDataTypeOp.JSON,
            dataType: getDataType(dataType),
          })
        } else if (
          getDataType(contentType) === MessagePayloadDataTypeOp.TEXT
        ) {
          this.sendText({
            requestId,
            text: String(data),
            type: MessagePayloadType.Request,
            contentType: MessagePayloadDataTypeOp.TEXT,
            dataType: getDataType(dataType),
          })
        } else {
          this.sendBuf({
            requestId,
            buf: data,
            type: MessagePayloadType.Request,
            contentType: MessagePayloadDataTypeOp.BIN,
            dataType: getDataType(dataType),
          })
        }
      } catch (error) {
        requestPromiseTask.reject(error)
      }

      return requestPromiseTask.promise
        .catch((e: unknown) => {
          const code = e instanceof MessageError ? e.code : undefined
          const reason = e instanceof MessageError ? e.reason : undefined
          logger?.error('request id=%d %d %j', requestId, code, reason)
          throw e
        })
        .finally(() => {
          if (signal) delete signal.reject
          cancelTimer()
          this.handlers.delete(requestId)
          this.sessionMgr.dropResponse(requestId)
        })
    }

    return this.afterHandshake(requestTask)
  }

  /**
   * 相应接口给当前请求
   */
  response({ requestId, contentType, dataType, data }: ResponseParams): void {
    if (MessagePayloadDataTypeOp.BIN === dataType) {
      this.sendBuf({
        requestId,
        buf: data,
        type: MessagePayloadType.Response,
        contentType,
        dataType,
      })
    } else if (MessagePayloadDataTypeOp.TEXT === dataType) {
      this.sendText({
        requestId,
        text: String(data),
        type: MessagePayloadType.Response,
        contentType,
        dataType,
      })
    } else if (MessagePayloadDataTypeOp.JSON === dataType) {
      this.sendJson({
        requestId,
        json: data,
        type: MessagePayloadType.Response,
        contentType,
        dataType,
      })
    } else {
      const empty = dataType === MessagePayloadDataTypeOp.EMPTY && data == null
      this.sendBuf({
        requestId,
        buf: empty ? Buffer.alloc(0) : data,
        type: MessagePayloadType.Response,
        contentType,
        dataType: empty ? dataType : MessagePayloadDataTypeOp.BIN,
      })
    }
  }

  /**
   * call 模式调用接口到伴生服务
   */
  call(data: unknown, signal?: MessageSignal): Promise<void> {
    if (signal?.reason) return Promise.reject(signal.reason)
    let contentType: number = MessagePayloadDataTypeOp.JSON

    if (typeof data === 'string') {
      contentType = MessagePayloadDataTypeOp.TEXT
    } else if (isPlainObject(data)) {
      contentType = MessagePayloadDataTypeOp.JSON
    } else if (isBinary(data)) {
      contentType = MessagePayloadDataTypeOp.BIN
    }

    return this.afterHandshake(() => {
      if (signal?.reason) throw signal.reason
      if (contentType === MessagePayloadDataTypeOp.JSON) {
        this.sendJson({
          json: data,
          type: MessagePayloadType.Notify,
          contentType: MessagePayloadDataTypeOp.JSON,
          dataType: MessagePayloadDataTypeOp.EMPTY,
        })
      } else if (contentType === MessagePayloadDataTypeOp.TEXT) {
        this.sendText({
          text: String(data),
          type: MessagePayloadType.Notify,
          contentType: MessagePayloadDataTypeOp.TEXT,
          dataType: MessagePayloadDataTypeOp.EMPTY,
        })
      } else {
        this.sendBuf({
          buf: data,
          type: MessagePayloadType.Notify,
          contentType: MessagePayloadDataTypeOp.BIN,
          dataType: MessagePayloadDataTypeOp.EMPTY,
        })
      }
    })
  }
}
