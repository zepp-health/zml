import { createDeviceMessage } from './device-message.js'
import { httpRequest } from './httpRequest.js'
import { createRequestScope } from './request-scope.js'
export { generateRandom12 } from './request-scope.js'

export function appPlugin(opts) {
  const messaging = createDeviceMessage()
  let globalData
  return {
    onCreate() {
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
    onDestroy() {
      this._requests?.close()
      try {
        messaging.disConnect()
      } finally {
        if (globalData?.messaging === messaging) delete globalData.messaging
        globalData = undefined
      }
    },
    request(data, opts = {}) {
      return this._requests.request(this.messaging, data, opts)
    },
    call(data) {
      return this._requests.call(this.messaging, data)
    },
    httpRequest,
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.messaging'
