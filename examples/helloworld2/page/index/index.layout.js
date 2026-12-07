import { getText } from '@zos/i18n'
import { getDeviceInfo } from '@zos/device'
import {
  actionBounds,
  actionButton,
  testTitle,
  testStatus,
  updateStatus,
} from '../../../shared/action-ui'

export const layout = {
  render(vm) {
    const screen = getDeviceInfo()
    testTitle(getText('appName'), screen)
    this.status = testStatus(screen, 0.26, 0.3, getText('readyToSend'))
    actionButton(actionBounds(screen, 0.6), getText('requestPhone'), () =>
      vm.getDataFromMobile(),
    )
    actionButton(actionBounds(screen, 0.74), getText('notifyPhone'), () =>
      vm.notifyMobile(),
    )
  },
  showResult(text, tone = 'success') {
    updateStatus(this.status, text, tone)
  },
}
