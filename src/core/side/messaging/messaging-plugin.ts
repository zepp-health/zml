import type {
  MessageReply,
  MessageRequestOptions,
  MessageSignal,
  WrappedMessaging,
} from '../../common/message.ts'
import { messaging } from './side-message.ts'

export interface SideFetchOptions {
  url?: string | undefined
  baseURL?: string | undefined
  method?: string | undefined
  headers?: Record<string, string> | undefined
  body?: unknown
  timeout?: number | undefined
  [key: string]: unknown
}

export interface SideFetchResponse {
  status?: number | undefined
  statusText?: string | undefined
  headers?: unknown
  body?: unknown
}

export interface SideRequest {
  method?: string | undefined
  params?: unknown
  [key: string]: unknown
}

export type SideReply = MessageReply

export interface MessagingPluginHost {
  messaging?: WrappedMessaging | undefined
  _pendingRequests?: Set<MessageSignal> | null | undefined
  _callOwner?: MessageSignal | undefined
  _onCall?: ((data: unknown) => unknown) | null | undefined
  _onRequest?: ((req: unknown, respond: SideReply) => unknown) | null | undefined
  onCall?: ((this: MessagingPluginHost, data: unknown) => unknown) | undefined
  onRequest?:
    | ((this: MessagingPluginHost, req: unknown, res: SideReply) => unknown)
    | undefined
  onInit(this: MessagingPluginHost): void
  onDestroy(this: MessagingPluginHost): void
  request(
    this: MessagingPluginHost,
    data: unknown,
    opts?: MessageRequestOptions,
  ): Promise<unknown>
  call(this: MessagingPluginHost, data: unknown): Promise<void> | undefined
  __onRequest(this: MessagingPluginHost, req: unknown, res: SideReply): unknown
  fetch(
    this: MessagingPluginHost,
    opt: SideFetchOptions,
  ): Promise<SideFetchResponse>
  httpRequestHandler(
    this: MessagingPluginHost,
    req: SideRequest,
    res: SideReply,
  ): Promise<unknown>
  log?: ((...args: unknown[]) => void) | undefined
  error?: ((...args: unknown[]) => void) | undefined
}

interface Catchable {
  catch(onrejected: (reason: unknown) => unknown): unknown
}

declare function fetch(opt: SideFetchOptions): Promise<SideFetchResponse>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSideRequest(value: unknown): value is SideRequest {
  return isRecord(value)
}

function isFetchOptions(value: unknown): value is SideFetchOptions {
  return isRecord(value)
}

function isCatchable(value: unknown): value is Catchable {
  return isRecord(value) && typeof value['catch'] === 'function'
}

function formatTime(date: Date): string {
  return date.toTimeString().split(' ')[0] ?? ''
}

function addBaseURL(opts: SideFetchOptions): SideFetchOptions {
  const params: SideFetchOptions = {
    timeout: 10000,
    ...opts,
  }

  if (params.baseURL) {
    params.url = new URL(String(params.url), params.baseURL).toString()
  }

  return params
}

const services = new Set<MessagingPluginHost>()

function dispatchRequest(req: unknown, respond: SideReply): unknown {
  const first = services.values().next().value
  if (!first) return undefined
  if (isSideRequest(req) && req.method === 'http.request') {
    const reply = first._onRequest?.(req, respond)
    if (isCatchable(reply)) {
      return reply.catch((error: unknown) =>
        first.error?.('HTTP reply failed', error),
      )
    }
    return undefined
  }
  const handlers = Array.from(services).filter((service) => service.onRequest)
  if (!handlers.length)
    return respond({ message: 'No request handler registered' })
  for (const service of handlers) {
    if (services.has(service)) service._onRequest?.(req, respond)
  }
  return undefined
}

export function messagingPlugin(): MessagingPluginHost {
  return {
    onInit(this: MessagingPluginHost): void {
      this._pendingRequests = new Set<MessageSignal>()
      const owner: MessageSignal = {}
      this._callOwner = owner
      this.messaging = messaging
      const onCall = this.onCall?.bind(this)
      this._onCall = onCall
      this._onRequest = (req: unknown, respond: SideReply) =>
        this.__onRequest(req, (...args: Parameters<SideReply>) => {
          if (!owner.reason) return respond(...args)
          return undefined
        })
      this.messaging.onCall(onCall)

      services.add(this)
      if (services.size === 1) this.messaging.onRequest(dispatchRequest).start()
    },
    onDestroy(this: MessagingPluginHost): void {
      const reason = new Error('Request owner destroyed')
      if (this._callOwner) this._callOwner.reason = reason
      for (const signal of this._pendingRequests ?? []) {
        signal.reason = reason
        signal.reject?.(signal.reason)
      }
      this._pendingRequests?.clear()
      this._pendingRequests = null
      if (this._onCall) {
        this.messaging?.offOnCall(this._onCall)
      }

      if (services.delete(this) && !services.size) {
        this.messaging?.offOnRequest(dispatchRequest).stop()
      }
      this._onRequest = null
      this._onCall = null
    },
    request(
      this: MessagingPluginHost,
      data: unknown,
      opts: MessageRequestOptions = {},
    ): Promise<unknown> {
      const pending = this._pendingRequests
      if (!pending || !this.messaging)
        return Promise.reject(new Error('Request owner destroyed'))
      const signal: MessageSignal = {}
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
    call(this: MessagingPluginHost, data: unknown): Promise<void> | undefined {
      return this.messaging?.call(data, this._callOwner)
    },
    __onRequest(
      this: MessagingPluginHost,
      req: unknown,
      res: SideReply,
    ): unknown {
      if (isSideRequest(req) && req.method === 'http.request') {
        return this.httpRequestHandler(req, res)
      }
      if (this.onRequest) return this.onRequest(req, res)
      return res({ message: 'No request handler registered' })
    },
    fetch(opt: SideFetchOptions): Promise<SideFetchResponse> {
      return fetch(addBaseURL(opt))
    },
    async httpRequestHandler(
      this: MessagingPluginHost,
      req: SideRequest,
      res: SideReply,
    ): Promise<unknown> {
      const start = new Date()
      const params = isFetchOptions(req.params) ? req.params : undefined
      const url = params?.url
      try {
        let result: SideFetchResponse | undefined
        try {
          result = await this.fetch(params ?? {})
        } catch (e: unknown) {
          const err = isRecord(e) ? e : undefined
          this.error?.('http error url=%s', url, err?.['message'], err?.['data'])
          return res({
            code: err?.['code'],
            message: err?.['message'] ?? String(e),
            data: err?.['data'],
          })
        }
        return res(null, {
          status: result?.status,
          statusText: result?.statusText,
          headers: result?.headers,
          body: result?.body,
        })
      } finally {
        const end = new Date()
        this.log?.(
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
