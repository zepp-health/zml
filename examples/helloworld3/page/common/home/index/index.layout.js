import { getText } from '@zos/i18n'
import { testMenu } from '../../../../../shared/action-ui'

export const layout = {
  render(vm) {
    testMenu(getText('appName'), [
      [getText('bleRequest'), () => vm.goBlePage()],
      [getText('httpRequest'), () => vm.goBleHttp()],
      [getText('fileTransfer'), () => vm.goFilePage()],
    ])
  },
}
