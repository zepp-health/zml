import { BasePage } from '@zeppos/zml/base/base-page'
import {
  BgService,
  appServicePlugin,
} from '@zeppos/zml/3.0/module/app-service/plugin/app-service'
import { parse } from '@zeppos/zml/3.0/module/qs/index'
import { servicePath } from '../shared/service'

BasePage.use(appServicePlugin, servicePath)

AppService(
  BasePage({
    onInit(params) {
      BgService.onMessage = (message) => {
        BgService.postMessage('Message: ' + message)
      }
      this.report('Started', params)
    },
    onEvent(params) {
      this.report('Event', params)
    },
    report(kind, params) {
      const label = params ? parse(params).label : ''
      BgService.postMessage(label ? kind + ': ' + label : kind)
    },
  }),
)
