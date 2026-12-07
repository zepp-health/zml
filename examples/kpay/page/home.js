import { getDeviceInfo } from '@zos/device'
import { getText } from '@zos/i18n'
import { showToast } from '@zos/interaction'
import ui from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { getKPay } from '@zeppos/zml/kpay/page'
import { kpayConfig } from '../shared/kpay-config'
import {
  actionBounds,
  actionButton,
  testStatus,
  testTitle,
} from '../../shared/action-ui'

function buttonText() {
  return getKPay().isLicensed()
    ? getText('premiumUnlocked')
    : getText('buyOrRestore')
}

Page(
  BasePage({
    build() {
      const screen = getDeviceInfo()
      testTitle(getText('appName'), screen)
      if (!kpayConfig.id) {
        testStatus(screen, 0.28, 0.36, getText('setAppId'))
        return
      }

      const button = actionButton(
        actionBounds(screen, 0.49),
        buttonText(),
        async () => {
          if (this.waitingForCode) return
          const pay = getKPay()
          if (pay.isLicensed()) {
            showToast({ content: getText('premiumUnlocked') })
            return
          }
          this.waitingForCode = true
          this.refreshLicense()
          try {
            await pay.startPurchase({ waitForCode: true })
          } catch (error) {
            if (this.refreshLicense)
              showToast({
                content: error?.message || getText('codeFailed'),
              })
          } finally {
            this.waitingForCode = false
            if (this.refreshLicense) this.refreshLicense()
          }
        },
      )
      this.refreshLicense = () =>
        button.setProperty(ui.prop.MORE, {
          text: this.waitingForCode ? getText('gettingCode') : buttonText(),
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
