import { requireAppGlobalData } from '../utils.js'
import { httpRequest } from './httpRequest.js'
import { createRequestScope } from './request-scope.js'
export { generateRandom12 } from './request-scope.js'

export function pagePlugin(opts) {
  return {
    onInit() {
      const messaging = requireAppGlobalData('messaging')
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
    onDestroy() {
      this._requests?.close()
      if (this._onCall) {
        this.messaging.offOnCall(this._onCall)
      }

      if (this._onRequest) {
        this.messaging.offOnRequest(this._onRequest)
      }

      if (this._onBleChanged) {
        this.messaging.offOnBleChanged(this._onBleChanged)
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

pagePlugin.pluginId = 'zml.messaging'
