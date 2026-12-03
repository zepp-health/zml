import { messaging } from './side-message.js'

function formatTime(date) {
  return date.toTimeString().split(' ')[0]
}

function addBaseURL(opts) {
  const params = {
    timeout: 10000,
    ...opts,
  }

  if (params.baseURL) {
    params.url = new URL(params.url, params.baseURL).toString()
  }

  return params
}

const services = new Set()

function dispatchRequest(req, respond) {
  const first = services.values().next().value
  if (!first) return
  if (req?.method === 'http.request') {
    const reply = first._onRequest(req, respond)
    return reply?.catch?.((error) => first.error('HTTP reply failed', error))
  }
  const handlers = Array.from(services).filter((service) => service.onRequest)
  if (!handlers.length)
    return respond({ message: 'No request handler registered' })
  for (const service of handlers) {
    if (services.has(service)) service._onRequest(req, respond)
  }
}

export function messagingPlugin() {
  return {
    onInit() {
      this._pendingRequests = new Set()
      this._callOwner = {}
      this.messaging = messaging
      this._onCall = this.onCall?.bind(this)
      const owner = this._callOwner
      this._onRequest = (req, respond) =>
        this.__onRequest(req, (...args) => {
          if (!owner.reason) return respond(...args)
        })
      this.messaging.onCall(this._onCall)

      services.add(this)
      if (services.size === 1) this.messaging.onRequest(dispatchRequest).start()
    },
    onDestroy() {
      this._callOwner.reason = new Error('Request owner destroyed')
      for (const signal of this._pendingRequests || []) {
        signal.reason = this._callOwner.reason
        signal.reject?.(signal.reason)
      }
      this._pendingRequests?.clear()
      this._pendingRequests = null
      if (this._onCall) {
        this.messaging.offOnCall(this._onCall)
      }

      if (services.delete(this) && !services.size) {
        this.messaging.offOnRequest(dispatchRequest).stop()
      }
      this._onRequest = null
      this._onCall = null
    },
    request(data, opts = {}) {
      const pending = this._pendingRequests
      if (!pending) return Promise.reject(new Error('Request owner destroyed'))
      const signal = {}
      pending.add(signal)
      try {
        return this.messaging
          .request(data, opts, signal)
          .finally(() => pending.delete(signal))
      } catch (error) {
        pending.delete(signal)
        throw error
      }
    },
    call(data) {
      return this.messaging.call(data, this._callOwner)
    },
    __onRequest(req, res) {
      if (req?.method === 'http.request') {
        return this.httpRequestHandler(req, res)
      }
      if (this.onRequest) return this.onRequest(req, res)
      return res({ message: 'No request handler registered' })
    },
    fetch(opt) {
      return fetch(addBaseURL(opt))
    },
    async httpRequestHandler(req, res) {
      const start = new Date()
      const url = req.params?.url
      try {
        let result
        try {
          result = await this.fetch(req.params)
        } catch (e) {
          this.error('http error url=%s', url, e?.message, e?.data)
          return res({
            code: e?.code,
            message: e?.message ?? String(e),
            data: e?.data,
          })
        }
        return res(null, {
          status: result.status,
          statusText: result.statusText,
          headers: result.headers,
          body: result.body,
        })
      } finally {
        const end = new Date()
        this.log(
          'http url=%s %s %s elapsed=%dms',
          url,
          formatTime(start),
          formatTime(end),
          end.getTime() - start.getTime(),
        )
      }
    },
  }
}

export const API_LEVEL = __API_LEVEL__

messagingPlugin.pluginId = 'zml.messaging'
messagingPlugin.requires = ['zml.logger']
