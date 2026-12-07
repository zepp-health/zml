import { createDeviceMessage } from './device-message.ts'
import { httpRequest } from './httpRequest.ts'
import { createRequestScope } from './request-scope.ts'
import type {
  BleChangeHandler,
  CallHandler,
  RequestHandler,
  WrappedMessaging,
} from '../../common/message.ts'
export { generateRandom12 } from './request-scope.ts'

export type DeviceMessaging = WrappedMessaging

interface MessagingAppHost {
  globalData: {
    messaging?: DeviceMessaging
    [key: string]: unknown
  }
  messaging?: DeviceMessaging
  _requests?: ReturnType<typeof createRequestScope>
  _onCall?: CallHandler | undefined
  _onRequest?: RequestHandler | undefined
  _onBleChanged?: BleChangeHandler | undefined
  onCall?: CallHandler
  onRequest?: RequestHandler
  onBleChanged?: BleChangeHandler
}

export function appPlugin(_opts?: Record<string, unknown>) {
  const messaging = createDeviceMessage()
  let globalData: MessagingAppHost['globalData'] | undefined
  return {
    onCreate(this: MessagingAppHost) {
      this._requests = createRequestScope()
      globalData = this.globalData
      this.messaging = globalData.messaging = messaging
      this._onCall = this.onCall?.bind(this)
      this._onRequest = this._requests.onRequest(this.onRequest?.bind(this))
      this._onBleChanged = this.onBleChanged?.bind(this)
      this.messaging
        .onCall(this._onCall)
        .onRequest(this._onRequest)
        .onBleChanged(this._onBleChanged)
        .connect()
    },
    onDestroy(this: MessagingAppHost) {
      this._requests?.close()
      try {
        messaging.disConnect()
      } finally {
        if (globalData?.messaging === messaging) delete globalData.messaging
        globalData = undefined
      }
    },
    request(
      this: MessagingAppHost,
      data: unknown,
      opts: Record<string, unknown> = {},
    ) {
      return this._requests!.request(this.messaging!, data, opts)
    },
    call(this: MessagingAppHost, data: unknown) {
      return this._requests!.call(this.messaging!, data)
    },
    httpRequest,
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.messaging'
