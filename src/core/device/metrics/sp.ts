import { ui } from '../../common/common.ts'

const _dpi_sp: (s: number) => number = ui?.sp ?? ((s: number) => s)

function sp(num: number): {
  [Symbol.toPrimitive](hint: string): string | number
} {
  return {
    [Symbol.toPrimitive](hint: string): string | number {
      return hint === 'string' ? `${num.toFixed(0)}sp` : _dpi_sp(num)
    },
  }
}

export { sp }
