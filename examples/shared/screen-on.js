import { setPageBrightTime, resetPageBrightTime } from '@zos/display'

// Keep the page lit for 10 minutes; Zepp resets it when the page is destroyed.
export function keepScreenOn() {
  return setPageBrightTime({ brightTime: 600000 })
}

export function restoreScreen() {
  return resetPageBrightTime()
}
