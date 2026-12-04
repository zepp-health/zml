import { getDeviceInfo } from '@zos/device'
import { showToast } from '@zos/interaction'
import ui from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { getKPay } from '@zeppos/zml/kpay/page'
import { kpayConfig } from '../shared/kpay-config'

function buttonText() {
  return getKPay().isLicensed() ? 'Premium unlocked' : 'Buy or restore'
}

Page(
  BasePage({
    build() {
      const { width, height } = getDeviceInfo()
      const bounds = {
        x: Math.round(width * 0.12),
        w: Math.round(width * 0.76),
        text_size: Math.round(width / 16),
        color: 0xffffff,
      }
      if (!kpayConfig.id) {
        ui.createWidget(ui.widget.TEXT, {
          ...bounds,
          y: Math.round(height / 4),
          h: Math.round(height / 2),
          align_h: ui.align.CENTER_H,
          align_v: ui.align.CENTER_V,
          text_style: ui.text_style.WRAP,
          text: 'Set your KiezelPay app ID in shared/kpay-config.js',
        })
        return
      }

      const buttonOptions = {
        ...bounds,
        y: Math.round(height * 0.4),
        h: Math.round(height * 0.2),
        radius: Math.round(width / 12),
        normal_color: 0x234c70,
        press_color: 0x356c97,
        text: buttonText(),
        click_func: () => {
          const pay = getKPay()
          if (pay.isLicensed()) {
            showToast({ content: 'Premium unlocked' })
            return
          }
          pay.startPurchase().catch(() => {
            if (this.refreshLicense)
              showToast({ content: 'Check phone connection and retry' })
          })
        },
      }
      const button = ui.createWidget(ui.widget.BUTTON, buttonOptions)
      this.refreshLicense = () =>
        button.setProperty(ui.prop.MORE, {
          ...buttonOptions,
          text: buttonText(),
        })
    },
    onResume() {
      this.refreshLicense?.()
    },
    onDestroy() {
      this.refreshLicense = null
    },
  }),
)
