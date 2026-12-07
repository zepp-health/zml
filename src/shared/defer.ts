import { setTimeout } from './setTimeout.ts'
import { Promise } from './promise.ts'

export interface DeferredObject<T = unknown> {
  canceled: boolean
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
  cancel: () => void
}

export function Deferred<T = unknown>(): DeferredObject<T> {
  const defer = {
    canceled: false,
  } as DeferredObject<T>

  defer.promise = new Promise<T>(function (resolve, reject) {
    defer.resolve = resolve
    defer.reject = reject
  })

  defer.cancel = () => {
    defer.canceled = true
    defer.reject(new Error('Task canceled'))
  }

  return defer
}

export function delay(ms: number): Promise<void> {
  const defer = Deferred<void>()

  setTimeout(defer.resolve, ms)

  return defer.promise
}
