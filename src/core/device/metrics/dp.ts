import { setting } from '../../common/common.ts'

const dpiFactor = setting?.getFontSizeInfo?.()?.DPIFactor ?? 1

export function dp(num: number): {
  [Symbol.toPrimitive](hint: string): string | number
} {
  return {
    [Symbol.toPrimitive](hint: string): string | number {
      return hint === 'string' ? `swdpi(${num.toFixed(0)})` : num * dpiFactor
    },
  }
}
