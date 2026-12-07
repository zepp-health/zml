import { _r } from '../../../shared/platform.js'
const { queryPermission, requestPermission } = _r('@zos/app')
const { showToast } = _r('@zos/interaction')

function batchStatus(permissions, statuses) {
  if (
    !permissions.length ||
    !Array.isArray(statuses) ||
    statuses.length !== permissions.length
  )
    return 1
  let result = 2
  for (const status of statuses) {
    if (status === 0) result = 0
    else if (status !== 2) return 1
  }
  return result
}

const prompts = new Map()

export class Permission {
  static PermissionStatus = { unauthorized: 0, error: 1, authorized: 2 }
  static RequestPermissionResult = { cancel: 0, error: 1, granted: 2 }

  static status(permissions) {
    return batchStatus(permissions, queryPermission({ permissions }))
  }

  static request(permissions, cb) {
    let status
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
    const listener = (result) => cb?.(result)
    const pending = prompts.get(key)
    const listeners = pending || new Set()
    listeners.add(listener)
    function cancel() {
      listeners.delete(listener)
      if (!listeners.size && prompts.get(key) === listeners) prompts.delete(key)
    }
    if (pending) return cancel
    prompts.set(key, listeners)
    function finish(code, error) {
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
      const result =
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
      let failure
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
        callback: (results) => finish(batchStatus(permissions, results)),
      })
      if (immediate !== 0) finish(immediate === 2 ? 2 : 1)
    } catch (error) {
      if (prompts.get(key) !== listeners) throw error
      finish(1, error)
    }
    return cancel
  }
}
