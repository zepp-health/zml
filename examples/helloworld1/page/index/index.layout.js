import { getText } from '@zos/i18n'
import { actionScreen, updateStatus } from '../../../shared/action-ui'

export const layout = {
  render(vm) {
    this.status = actionScreen(
      getText('appName'),
      getText('readyToSend'),
      getText('sendRequest'),
      () => vm.getDataFromNetwork(),
    )
  },
  updateTxtSuccess(text) {
    updateStatus(this.status, text, 'success')
  },
  updateTxtError(message) {
    updateStatus(this.status, message, 'error')
  },
}
