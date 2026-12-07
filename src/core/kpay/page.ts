import { _r } from '../../shared/platform.ts'
import { requireAppGlobalData } from '../device/utils.ts'
import type { KPayApi, KPayState } from './app.ts'

export function getKPay(): KPayApi {
  return requireAppGlobalData<KPayApi>('kpay')
}

// Only the declared purchase page owns the widgets and the back gesture.
export function pagePlugin(options: { kpayDialog?: boolean } = {}) {
  if (!options.kpayDialog) return
  const language = _r('@zos/settings')?.getLanguage?.() ?? -1
  const strings: Record<number, readonly [string, string, string]> = {
    0: ['购买成功', '输入购买码', '恢复购买'],
    1: ['購買成功', '輸入購買碼', '恢復購買'],
    3: ['Compra completada', 'Introduce el código', 'Restaurar compra'],
    6: ['Achat confirmé', 'Saisir le code', 'Restaurer'],
    7: ['Kauf bestätigt', 'Code eingeben', 'Kauf wiederherstellen'],
    16: ['Aankoop voltooid', 'Code invoeren', 'Aankoop herstellen'],
  }
  const [complete, enterCode, restore] = strings[language] ?? [
    'Payment complete',
    'Enter code',
    'Restore purchase',
  ]
  let detach: (() => void) | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let label: { setProperty(prop: unknown, value: unknown): void } | null = null
  let state: KPayState | undefined
  let gesture:
    | {
        GESTURE_RIGHT: number
        onGesture(opts: { callback: (event: number) => boolean }): void
        offGesture(): void
      }
    | undefined
  function render() {
    if (!label || !state) return
    const paid = state.status === 'licensed'
    const text = paid
      ? complete
      : enterCode +
        ' · kzl.io/code\n' +
        state.paymentCode +
        '\n\n' +
        restore +
        '\nkzl.io/unlock'
    label.setProperty(_r('@zos/ui').prop.TEXT, text)
    clearTimeout(closeTimer)
    if (paid) closeTimer = setTimeout(() => _r('@zos/router').back(), 2000)
  }
  return {
    onInit() {
      detach = getKPay().attachDialog((next: KPayState) => {
        state = next
        render()
      })
      gesture = _r('@zos/interaction')
      gesture.onGesture({
        callback(event: number) {
          if (event !== gesture?.GESTURE_RIGHT || state?.status === 'licensed')
            return false
          _r('@zos/router').exit()
          return true
        },
      })
    },
    build() {
      if (label) return
      const ui = _r('@zos/ui')
      const { width, height } = _r('@zos/device').getDeviceInfo()
      label = ui.createWidget(ui.widget.TEXT, {
        x: Math.round(width * 0.12),
        y: Math.round(height * 0.2),
        w: Math.round(width * 0.76),
        h: Math.round(height * 0.6),
        text: '',
        color: 0xffffff,
        text_size: Math.round(width / 16),
        align_h: ui.align.CENTER_H,
        align_v: ui.align.CENTER_V,
        text_style: ui.text_style.WRAP,
      })
      render()
    },
    onDestroy() {
      // Device QJSC fails when the minifier combines an optional call with this sequence.
      if (detach) detach()
      clearTimeout(closeTimer)
      label = null
      gesture?.offGesture()
    },
  }
}
pagePlugin.pluginId = 'zml.kpay-dialog'
