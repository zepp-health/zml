import { zosApp } from '../../common/common.ts'
import type {
  MessageReply,
  MessageRequestOptions,
  MessageSignal,
  RequestHandler,
} from '../../common/message.ts'
import { Deferred } from '../../../shared/defer.ts'

export type { MessageReply as RequestReply, RequestHandler }
type Listener = (_?: unknown, value?: unknown) => void
export type MessagingLike = {
  _requestEventSequence?: number | undefined
  request(
    data: unknown,
    opts?: MessageRequestOptions,
    signal?: MessageSignal,
  ): Promise<unknown>
  call?(data: unknown, signal?: MessageSignal): Promise<unknown>
}

export function generateRandom12(): string {
  return String(Math.floor(100000000000 + Math.random() * 900000000000))
}

// Native message callbacks settle the promise in the requesting page's JS context.
export function createRequestScope() {
  const pending = new Set<(reason: unknown) => void>()
  const owner: MessageSignal = {}
  const prefix = generateRandom12()
  return {
    onRequest(
      handler?: RequestHandler | undefined,
    ): RequestHandler | undefined {
      if (!handler) return
      return (req: unknown, reply: MessageReply) =>
        handler(req, (...args: Parameters<MessageReply>) => {
          if (!owner.reason) return reply(...args)
        })
    },
    request(
      messaging: MessagingLike,
      data: unknown,
      opts?: MessageRequestOptions,
    ): Promise<unknown> {
      const task = Deferred<unknown>()
      if (owner.reason) {
        task.reject(owner.reason)
        return task.promise
      }
      // App and Page bundles share this transport and the native event namespace.
      messaging._requestEventSequence =
        (messaging._requestEventSequence || 0) + 1
      const id = prefix + ':' + messaging._requestEventSequence
      const result = 'response:result:' + id
      const error = 'response:error:' + id
      const signal: MessageSignal = {}
      function finish(settle: (value: unknown) => void, value: unknown) {
        if (!pending.delete(cancel)) return
        const listeners: Array<[string, Listener]> = [
          [result, resolve],
          [error, reject],
        ]
        for (const [event, handler] of listeners) {
          try {
            zosApp!.offMessage(event, handler)
          } catch (err) {
            console.error('Request listener cleanup failed', err)
          }
        }
        settle(value)
      }
      function resolve(_?: unknown, value?: unknown) {
        finish(task.resolve, value)
      }
      function reject(_?: unknown, reason?: unknown) {
        finish(task.reject, reason)
      }
      function cancel(reason: unknown) {
        signal.reason = reason
        signal.reject?.(reason)
        finish(task.reject, reason)
      }
      function post(event: string, value: unknown) {
        if (!pending.has(cancel)) return
        try {
          if (zosApp!.postMessage(event, value) === false)
            cancel(new Error('Request event delivery failed'))
        } catch (err) {
          cancel(err)
        }
      }
      pending.add(cancel)
      try {
        if (
          zosApp!.onMessage(result, resolve) === false ||
          zosApp!.onMessage(error, reject) === false
        ) {
          throw new Error('Request event registration failed')
        }
        messaging.request(data, opts, signal).then(
          (value) => post(result, value),
          (reason) => post(error, reason),
        )
      } catch (err) {
        cancel(err)
      }
      return task.promise
    },
    call(messaging: MessagingLike, data: unknown): Promise<unknown> | undefined {
      return messaging.call?.(data, owner)
    },
    close() {
      owner.reason = new Error('Request owner destroyed')
      for (const cancel of pending) cancel(owner.reason)
    },
  }
}
