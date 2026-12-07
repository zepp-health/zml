import { actionScreen, updateStatus } from '../../../../../shared/action-ui'

export const layout = {
  render(vm) {
    this.status = actionScreen('Heart Rate', 'Ready to sync', 'Sync data', () =>
      vm.start(),
    )
  },
  updateTxtUploading() {
    updateStatus(this.status, 'Syncing…')
  },
  updateTxtSuccess() {
    updateStatus(this.status, 'Sync complete', 'success')
  },
  updateTxtError(text = 'Sync failed') {
    updateStatus(this.status, text, 'error')
  },
}
