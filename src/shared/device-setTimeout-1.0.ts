type TimerRef = ReturnType<typeof globalThis.setTimeout>

declare const timer: {
  createTimer(
    delay: number,
    period: number,
    callback: () => void,
    config: Record<string, unknown>,
  ): TimerRef
  stopTimer(timerRef: TimerRef): void
}

export function clearTimeout(timerRef: TimerRef | undefined): void {
  if (timerRef) timer.stopTimer(timerRef)
}

export function setTimeout(
  func: (() => void) | null | undefined,
  ms: number,
): TimerRef {
  const timer1 = timer.createTimer(
    ms || 1,
    ms || 1,
    function () {
      clearTimeout(timer1)
      func && func()
    },
    {},
  )

  return timer1
}

if (typeof globalThis.setTimeout === 'undefined') {
  globalThis.setTimeout = setTimeout as unknown as typeof globalThis.setTimeout
  globalThis.clearTimeout =
    clearTimeout as unknown as typeof globalThis.clearTimeout
}
