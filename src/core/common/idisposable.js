export class DisposedError extends Error {}

export const dispose = '__$dispose'

export function safeDispose(instance) {
  if (instance === null || typeof instance !== 'object') return
  try {
    const release = instance[dispose]
    if (typeof release === 'function') release.call(instance)
  } catch (error) {
    return error
  }
}

export function safeDisposeAll(instances) {
  if (
    typeof instances === 'object' &&
    instances !== null &&
    typeof instances[Symbol.iterator] === 'function'
  ) {
    return [...instances].map(safeDispose)
  }
  return []
}

export function create(callback) {
  return {
    [dispose]: () => {
      const release = callback
      callback = undefined
      release && release()
    },
  }
}

export function checkDisposed(instance) {
  if (instance.disposed)
    throw new DisposedError('Try to access to a disposed instance')
}
