import { zosApp } from '../../common/common.js'
import { Deferred } from '../../../shared/defer.js'

export function generateRandom12() {
  return String(Math.floor(100000000000 + Math.random() * 900000000000))
}

// Native message callbacks settle the promise in the requesting page's JS context.
export function createRequestScope() {
  const pending = new Set()
  const owner = {}
  const prefix = generateRandom12()
  return {
    onRequest(handler) {
      if (!handler) return
      return (req, reply) =>
        handler(req, (...args) => {
          if (!owner.reason) return reply(...args)
        })
    },
    request(messaging, data, opts) {
      const task = Deferred()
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
      const signal = {}
      function finish(settle, value) {
        if (!pending.delete(cancel)) return
        for (const [event, handler] of [
          [result, resolve],
          [error, reject],
        ]) {
          try {
            zosApp.offMessage(event, handler)
          } catch (err) {
            console.error('Request listener cleanup failed', err)
          }
        }
        settle(value)
      }
      function resolve(_, value) {
        finish(task.resolve, value)
      }
      function reject(_, reason) {
        finish(task.reject, reason)
      }
      function cancel(reason) {
        signal.reason = reason
        signal.reject?.(reason)
        finish(task.reject, reason)
      }
      function post(event, value) {
        if (!pending.has(cancel)) return
        try {
          if (zosApp.postMessage(event, value) === false)
            cancel(new Error('Request event delivery failed'))
        } catch (err) {
          cancel(err)
        }
      }
      pending.add(cancel)
      try {
        if (
          zosApp.onMessage(result, resolve) === false ||
          zosApp.onMessage(error, reject) === false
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
    call(messaging, data) {
      return messaging.call(data, owner)
    },
    close() {
      owner.reason = new Error('Request owner destroyed')
      for (const cancel of pending) cancel(owner.reason)
    },
  }
}
