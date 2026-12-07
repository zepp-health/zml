export class DisposedError extends Error {}

export const dispose = '__$dispose'

export interface DisposableResource {
  [dispose](): unknown
}

type DisposableObject = object & { [dispose]?: () => unknown }

export function safeDispose(instance: unknown): unknown {
  if (instance === null || typeof instance !== 'object') return undefined
  try {
    const release = (instance as DisposableObject)[dispose]
    if (typeof release === 'function') release.call(instance)
  } catch (error) {
    return error
  }
  return undefined
}

export function safeDisposeAll(instances: unknown): unknown[] {
  if (
    typeof instances === 'object' &&
    instances !== null &&
    typeof (instances as Iterable<unknown>)[Symbol.iterator] === 'function'
  ) {
    return [...(instances as Iterable<unknown>)].map(safeDispose)
  }
  return []
}

export function create(callback?: () => unknown): DisposableResource {
  return {
    [dispose]: () => {
      const release = callback
      callback = undefined
      release && release()
    },
  }
}

export function checkDisposed(instance: { disposed?: boolean }): void {
  if (instance.disposed)
    throw new DisposedError('Try to access to a disposed instance')
}
