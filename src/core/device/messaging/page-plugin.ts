import { requireAppGlobalData } from '../utils.ts'
import { httpRequest } from './httpRequest.ts'
import { createRequestScope } from './request-scope.ts'
import type {
  BleChangeHandler,
  CallHandler,
  RequestHandler,
} from '../../common/message.ts'
import type { DeviceMessaging } from './app-plugin.ts'
export { generateRandom12 } from './request-scope.ts'

export interface MessagingPageHost {
  state: {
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

export function pagePlugin(_opts?: Record<string, unknown>) {
  return {
    onInit(this: MessagingPageHost) {
      const messaging = requireAppGlobalData<DeviceMessaging>('messaging')
      this._requests = createRequestScope()
      this.messaging = this.state.messaging = messaging
      this._onCall = this.onCall?.bind(this)
      this._onRequest = this._requests.onRequest(this.onRequest?.bind(this))
      this._onBleChanged = this.onBleChanged?.bind(this)
      this.messaging
        .onCall(this._onCall)
        .onRequest(this._onRequest)
        .onBleChanged(this._onBleChanged)
    },
    onDestroy(this: MessagingPageHost) {
      this._requests?.close()
      if (this._onCall) {
        this.messaging?.offOnCall(this._onCall)
      }

      if (this._onRequest) {
        this.messaging?.offOnRequest(this._onRequest)
      }

      if (this._onBleChanged) {
        this.messaging?.offOnBleChanged(this._onBleChanged)
      }
    },
    request(
      this: MessagingPageHost,
      data: unknown,
      opts: Record<string, unknown> = {},
    ) {
      return this._requests!.request(this.messaging!, data, opts)
    },
    call(this: MessagingPageHost, data: unknown) {
      return this._requests!.call(this.messaging!, data)
    },
    httpRequest,
  }
}

export const API_LEVEL = __API_LEVEL__

pagePlugin.pluginId = 'zml.messaging'
