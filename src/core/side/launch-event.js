// A cold launch supplies the first event before the service's own onInit runs.
export function subscribeLaunchEvent(reason, callback, subscribe, unsubscribe) {
  let pending
  let timer
  let active = true
  const listener = (event) => {
    if (!active) return
    if (pending) pending.push(event)
    else callback(event)
  }

  function release() {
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
      pending = [sideService.launchArgs]
      timer = setTimeout(() => {
        timer = undefined
        try {
          for (const event of pending) {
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
