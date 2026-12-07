import { _r } from '../../../shared/platform.ts'

const { queryPermission, requestPermission } = _r('@zos/app')
const { showToast } = _r('@zos/interaction')

export type PermissionResult = { code?: number; error?: unknown }

function batchStatus(permissions: unknown, statuses: unknown): number {
  const requested = permissions as readonly unknown[]
  if (
    !requested.length ||
    !Array.isArray(statuses) ||
    statuses.length !== requested.length
  )
    return 1
  let result = 2
  for (const status of statuses as readonly unknown[]) {
    if (status === 0) result = 0
    else if (status !== 2) return 1
  }
  return result
}

type Cancel = () => void
type Listener = (result: PermissionResult) => unknown
const prompts = new Map<string, Set<Listener>>()

export class Permission {
  static PermissionStatus = { unauthorized: 0, error: 1, authorized: 2 }
  static RequestPermissionResult = { cancel: 0, error: 1, granted: 2 }

  static status(permissions: unknown): number {
    return batchStatus(permissions, queryPermission({ permissions }))
  }

  static request(permissions: unknown, cb?: Listener): Cancel | void {
    let status: number
    try {
      status = Permission.status(permissions)
    } catch (error) {
      // Zeus preview's QJSC fails on some minified optional calls.
      if (cb) cb({ error })
      return
    }
    if (status === 2) {
      if (cb) cb({ code: 2 })
      return
    }
    if (status !== 0) {
      if (showToast) showToast({ content: 'permission: query error' })
      if (cb) cb({ error: new Error('Unknown permission') })
      return
    }

    const key = JSON.stringify(permissions)
    const listener: Listener = (result) => cb?.(result)
    const pending = prompts.get(key)
    const listeners: Set<Listener> = pending || new Set()
    listeners.add(listener)
    function cancel() {
      listeners.delete(listener)
      if (!listeners.size && prompts.get(key) === listeners) prompts.delete(key)
    }
    if (pending) return cancel
    prompts.set(key, listeners)
    function finish(code: number, error?: unknown) {
      if (prompts.get(key) !== listeners) return
      prompts.delete(key)
      if (!listeners.size) return
      if (showToast)
        showToast({
          content:
            code === 2
              ? 'permission: granted'
              : code === 0
                ? 'permission: canceled'
                : 'permission: request error',
        })
      const result: PermissionResult =
        code === 2
          ? { code }
          : {
              error:
                error ??
                new Error(
                  code === 0
                    ? 'Permission canceled'
                    : 'Permission request failed',
                ),
            }
      let failure: unknown
      for (const notify of listeners) {
        try {
          notify(result)
        } catch (err) {
          failure ??= err
        }
      }
      listeners.clear()
      if (failure) throw failure
    }
    try {
      const immediate = requestPermission({
        permissions,
        callback: (results: unknown) => finish(batchStatus(permissions, results)),
      })
      if (immediate !== 0) finish(immediate === 2 ? 2 : 1)
    } catch (error) {
      if (prompts.get(key) !== listeners) throw error
      finish(1, error)
    }
    return cancel
  }
}
