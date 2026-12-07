export interface SideServiceLaunchRuntime {
  launchReasons?: Record<string, unknown> | undefined
  launchArgs?: unknown
}

export type LaunchListener<T = Record<string, unknown>> = (event: T) => void
export type LaunchSubscribe<T = Record<string, unknown>> = (
  listener: LaunchListener<T>,
) => unknown

declare const sideService: SideServiceLaunchRuntime | undefined

// A cold launch supplies the first event before the service's own onInit runs.
export function subscribeLaunchEvent<T = Record<string, unknown>>(
  reason: string,
  callback: LaunchListener<T>,
  subscribe: LaunchSubscribe<T>,
  unsubscribe: LaunchSubscribe<T>,
): () => void {
  let pending: T[] | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let active = true
  const listener: LaunchListener<T> = (event) => {
    if (!active) return
    if (pending) pending.push(event)
    else callback(event)
  }

  function release(): void {
    active = false
    if (timer !== undefined) clearTimeout(timer)
    pending = undefined
    unsubscribe(listener)
  }

  try {
    if (
      typeof sideService !== 'undefined' &&
      sideService.launchReasons?.[reason]
    ) {
      pending = [sideService.launchArgs as T]
      timer = setTimeout(() => {
        timer = undefined
        try {
          for (const event of pending ?? []) {
            if (!active) break
            callback(event)
          }
        } finally {
          pending = undefined
        }
      }, 1)
    }
    subscribe(listener)
  } catch (error) {
    release()
    throw error
  }
  return release
}
