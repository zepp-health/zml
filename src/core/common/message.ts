import { Logger } from '../../shared/logger.ts'
import {
  getDataType,
  MessagePayloadDataTypeOp,
  type DecodedPayloadFrame,
  type MessageBuilder,
  type MessageDataTypeName,
  type MessageRequestOptions,
  type MessageSignal,
  type RequestEventContext,
} from '../../shared/message.ts'
import { buf2str, buf2json, buf2bin } from '../../shared/data.ts'
import { isPlainObject } from '../../shared/utils.ts'
import { CallbackSet } from './callback-set.ts'

export type { MessageDataTypeName, MessageRequestOptions, MessageSignal }

export interface MessageReplyOptions {
  dataType?: string | undefined
}

export type MessageReply = (
  error: unknown,
  data?: unknown,
  opts?: MessageReplyOptions,
) => void

export type RequestReply = MessageReply

export type CallHandler = (payload: unknown) => unknown
export type RequestHandler = (payload: unknown, reply: MessageReply) => unknown
export type BleChangeHandler = (status: boolean) => unknown

export interface WrappedMessaging {
  shakeTimeout: number
  requestTimeout: number
  transport: MessageBuilder
  _requestEventSequence?: number | undefined
  onCall(cb?: CallHandler | undefined): this
  offOnCall(cb?: CallHandler | undefined): this
  call(data: unknown, signal?: MessageSignal): Promise<void>
  onRequest(cb?: RequestHandler | undefined): this
  registerRequestMethod(method: string, handler: RequestHandler): () => void
  initOnCall(): void
  initOnRequest(): void
  cancelAllRequest(): this
  offOnRequest(cb?: RequestHandler | undefined): this
  request(
    data: unknown,
    opts?: MessageRequestOptions,
    signal?: MessageSignal,
  ): Promise<unknown>
  connect(): void
  initOnBleChanged(): this
  onBleChanged(cb?: BleChangeHandler | undefined): this
  offOnBleChanged(cb?: BleChangeHandler | undefined): this
  disConnect(): this
  start(): this
  stop(): this
}

const logger = Logger?.getLogger('message-builder')

const shakeTimeout = 5000
const requestTimeout = 60000

const DEBUG = __DEBUG__

const HM_RPC = 'hmrpcv1'

export function wrapperMessage(
  messageBuilder: MessageBuilder,
): WrappedMessaging {
  const onCalls = new CallbackSet<[payload: unknown]>()
  const onRequests = new CallbackSet<[payload: unknown, reply: MessageReply]>()
  let requestMethods: Map<string, { handler: RequestHandler }> | undefined
  const onBleChanges = new CallbackSet<[status: boolean]>()
  const initialized = new Set<string>()
  function listenOnce<K extends 'call' | 'request' | 'bleStatusChanged'>(
    type: K,
    handler: K extends 'call'
      ? (frame: DecodedPayloadFrame) => void
      : K extends 'request'
        ? (ctx: RequestEventContext) => void
        : (status: boolean) => void,
  ) {
    if (initialized.has(type)) return
    messageBuilder.on(type, handler as never)
    initialized.add(type)
  }
  const messaging: WrappedMessaging = {
    shakeTimeout,
    requestTimeout,
    transport: messageBuilder,
    onCall(cb) {
      if (!cb) return this
      DEBUG && logger?.debug('register call handler=>%s', cb.toString())
      onCalls.add(cb)
      return this
    },
    offOnCall(cb) {
      onCalls.remove(cb)
      DEBUG &&
        logger?.debug(
          'unregister call handler=>%s',
          (cb ?? 'undefined').toString(),
        )
      return this
    },
    call(data, signal) {
      if (messageBuilder.isDevice && !signal?.reason)
        messageBuilder.fork(this.shakeTimeout)
      const payload = isPlainObject(data)
        ? data['contentType']
          ? data
          : {
              jsonrpc: HM_RPC,
              ...data,
            }
        : data
      return messageBuilder.call(payload, signal)
    },
    onRequest(cb) {
      if (!cb) return this
      onRequests.add(cb)
      return this
    },
    registerRequestMethod(method, handler) {
      if (!requestMethods) requestMethods = new Map()
      if (requestMethods.has(method))
        throw new Error('Message method already registered: ' + method)
      const entry = { handler }
      requestMethods.set(method, entry)
      return () => {
        if (requestMethods?.get(method) === entry) requestMethods.delete(method)
      }
    },
    initOnCall() {
      listenOnce('call', ({ contentType, payload: rawPayload }) => {
        let payload: unknown
        switch (contentType) {
          case MessagePayloadDataTypeOp.JSON:
            payload = buf2json(rawPayload)
            break
          case MessagePayloadDataTypeOp.TEXT:
            payload = buf2str(rawPayload)
            break
          case MessagePayloadDataTypeOp.BIN:
          default:
            payload = buf2bin(rawPayload)
            break
        }

        DEBUG && logger?.debug('onCall data=>%s', payload)
        onCalls.runAll(payload)
      })
    },
    initOnRequest() {
      listenOnce('request', (ctx) => {
        let payload: unknown

        switch (ctx.request.contentType) {
          case MessagePayloadDataTypeOp.JSON:
            payload = buf2json(ctx.request.payload)
            break
          case MessagePayloadDataTypeOp.TEXT:
            payload = buf2str(ctx.request.payload)
            break
          case MessagePayloadDataTypeOp.BIN:
          default:
            payload = buf2bin(ctx.request.payload)
            break
        }

        DEBUG && logger?.debug('request data=>%s', payload)
        const reply: MessageReply = (
          error,
          data,
          opts: MessageReplyOptions = {},
        ) => {
          if (error) {
            return ctx.response({
              dataType: 'json',
              data: {
                jsonrpc: HM_RPC,
                error:
                  error instanceof Error
                    ? { ...error, message: error.message }
                    : error,
              },
            })
          }
          const responseType =
            opts.dataType === undefined
              ? ctx.request.dataType
              : getDataType(opts.dataType)
          if (
            isPlainObject(payload) &&
            payload['jsonrpc'] === HM_RPC &&
            responseType === MessagePayloadDataTypeOp.JSON
          ) {
            data = { jsonrpc: HM_RPC, result: data }
          }
          return ctx.response(
            opts.dataType !== undefined
              ? { dataType: opts.dataType, data }
              : { data },
          )
        }
        const methodName = isPlainObject(payload)
          ? payload['method']
          : undefined
        const method =
          typeof methodName === 'string'
            ? requestMethods?.get(methodName)
            : undefined
        if (method) method.handler(payload, reply)
        else onRequests.runAll(payload, reply)
      })
    },
    cancelAllRequest() {
      messageBuilder.cancelRequests()
      return this
    },
    offOnRequest(cb) {
      onRequests.remove(cb)
      return this
    },
    request(data, opts = {}, signal) {
      messageBuilder.isDevice && messageBuilder.fork(this.shakeTimeout)
      DEBUG &&
        logger?.debug(
          'current request count=>%d',
          messageBuilder.getRequestCount(),
        )

      const payload = isPlainObject(data)
        ? opts.contentType
          ? data
          : {
              jsonrpc: HM_RPC,
              ...data,
            }
        : data

      return messageBuilder
        .request(
          payload,
          {
            timeout: this.requestTimeout,
            ...opts,
          },
          signal,
        )
        .then((resultPayload: unknown) => {
          if (
            !isPlainObject(resultPayload) ||
            resultPayload['jsonrpc'] !== HM_RPC
          ) {
            return resultPayload
          }

          // hmrpc
          const error = resultPayload['error']
          const result = resultPayload['result']
          if (error) {
            throw error
          }

          return result
        })
    },
    // 设备接口
    connect() {
      messageBuilder.connect(() => {
        DEBUG &&
          logger?.debug('DeviceApp messageBuilder connect with SideService')
      })
    },
    initOnBleChanged() {
      listenOnce('bleStatusChanged', (status) => {
        onBleChanges.runAll(status)
      })
      return this
    },
    onBleChanged(cb) {
      if (!cb) return this
      onBleChanges.add(cb)
      return this
    },
    offOnBleChanged(cb) {
      onBleChanges.remove(cb)
      return this
    },
    disConnect() {
      requestMethods?.clear()
      this.offOnRequest()
      this.offOnCall()
      this.offOnBleChanged()
      messageBuilder.disConnect(() => {
        DEBUG &&
          logger?.debug('DeviceApp messageBuilder disconnect SideService')
      })
      return this
    },
    // 伴生服务接口
    start() {
      messageBuilder.listen(() => {
        DEBUG &&
          logger?.debug(
            'SideService messageBuilder start to listen to DeviceApp',
          )
      })
      return this
    },
    stop() {
      requestMethods?.clear()
      this.offOnRequest()
      this.offOnCall()
      messageBuilder.disConnect(() => {
        DEBUG &&
          logger?.debug('SideService messageBuilder stop to listen to DeviceApp')
      })
      return this
    },
  }
  messaging.initOnCall()
  messaging.initOnRequest()
  if (messageBuilder.isDevice) messaging.initOnBleChanged()
  return messaging
}
