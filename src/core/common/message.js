import { Logger } from '../../shared/logger.js'
import { getDataType, MessagePayloadDataTypeOp } from '../../shared/message.js'
import { buf2str, buf2json, buf2bin } from '../../shared/data.js'
import { isPlainObject } from '../../shared/utils.js'
import { CallbackSet } from './callback-set.js'

const logger = Logger.getLogger('message-builder')

const shakeTimeout = 5000
const requestTimeout = 60000

const DEBUG = __DEBUG__

const HM_RPC = 'hmrpcv1'

export function wrapperMessage(messageBuilder) {
  const onCalls = new CallbackSet()
  const onRequests = new CallbackSet()
  let requestMethods
  const onBleChanges = new CallbackSet()
  const initialized = new Set()
  function listenOnce(type, handler) {
    if (initialized.has(type)) return
    messageBuilder.on(type, handler)
    initialized.add(type)
  }
  const messaging = {
    shakeTimeout,
    requestTimeout,
    transport: messageBuilder,
    onCall(cb) {
      if (!cb) return this
      DEBUG && logger.debug('register call handler=>%s', cb.toString())
      onCalls.add(cb)
      return this
    },
    offOnCall(cb) {
      onCalls.remove(cb)
      DEBUG &&
        logger.debug(
          'unregister call handler=>%s',
          (cb ?? 'undefined').toString(),
        )
      return this
    },
    call(data, signal) {
      if (messageBuilder.isDevice && !signal?.reason)
        messageBuilder.fork(this.shakeTimeout)
      data = isPlainObject(data)
        ? data.contentType
          ? data
          : {
              jsonrpc: HM_RPC,
              ...data,
            }
        : data
      return messageBuilder.call(data, signal)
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
        if (requestMethods.get(method) === entry) requestMethods.delete(method)
      }
    },
    initOnCall() {
      listenOnce('call', ({ contentType, payload }) => {
        switch (contentType) {
          case MessagePayloadDataTypeOp.JSON:
            payload = buf2json(payload)
            break
          case MessagePayloadDataTypeOp.TEXT:
            payload = buf2str(payload)
            break
          case MessagePayloadDataTypeOp.BIN:
          default:
            payload = buf2bin(payload)
            break
        }

        DEBUG && logger.debug('onCall data=>%s', payload)
        onCalls.runAll(payload)
      })
    },
    initOnRequest() {
      listenOnce('request', (ctx) => {
        let payload = ctx.request.payload

        switch (ctx.request.contentType) {
          case MessagePayloadDataTypeOp.JSON:
            payload = buf2json(payload)
            break
          case MessagePayloadDataTypeOp.TEXT:
            payload = buf2str(payload)
            break
          case MessagePayloadDataTypeOp.BIN:
          default:
            payload = buf2bin(payload)
            break
        }

        DEBUG && logger.debug('request data=>%s', payload)
        const reply = (error, data, opts = {}) => {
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
            payload?.jsonrpc === HM_RPC &&
            responseType === MessagePayloadDataTypeOp.JSON
          ) {
            data = { jsonrpc: HM_RPC, result: data }
          }
          return ctx.response({ ...opts, data })
        }
        const method = requestMethods?.get(payload?.method)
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
        logger.debug(
          'current request count=>%d',
          messageBuilder.getRequestCount(),
        )

      data = isPlainObject(data)
        ? opts.contentType
          ? data
          : {
              jsonrpc: HM_RPC,
              ...data,
            }
        : data

      return messageBuilder
        .request(
          data,
          {
            timeout: this.requestTimeout,
            ...opts,
          },
          signal,
        )
        .then((payload) => {
          if (!isPlainObject(payload) || payload.jsonrpc !== HM_RPC) {
            return payload
          }

          // hmrpc
          const { error, result } = payload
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
          logger.debug('DeviceApp messageBuilder connect with SideService')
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
        DEBUG && logger.debug('DeviceApp messageBuilder disconnect SideService')
      })
      return this
    },
    // 伴生服务接口
    start() {
      messageBuilder.listen(() => {
        DEBUG &&
          logger.debug(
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
          logger.debug('SideService messageBuilder stop to listen to DeviceApp')
      })
      return this
    },
  }
  messaging.initOnCall()
  messaging.initOnRequest()
  if (messageBuilder.isDevice) messaging.initOnBleChanged()
  return messaging
}
