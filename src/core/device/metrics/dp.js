import { setting } from '../../common/common.js'
const dpiFactor = setting?.getFontSizeInfo?.()?.DPIFactor ?? 1

export function dp(num) {
  return {
    [Symbol.toPrimitive](hint) {
      return hint === 'string' ? `swdpi(${num.toFixed(0)})` : num * dpiFactor
    },
  }
}
