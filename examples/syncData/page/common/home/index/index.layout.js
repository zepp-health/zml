import { getText } from '@zos/i18n'
import { testMenu } from '../../../../../shared/action-ui'

export const layout = {
  render(vm) {
    testMenu(getText('appName'), [
      [getText('heartRate'), () => vm.goHrPage()],
      [getText('location'), () => vm.goGeolocationPage()],
    ])
  },
}
