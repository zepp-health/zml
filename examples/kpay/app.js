import { BaseApp } from '@zeppos/zml/base-app'
import { appPlugin } from '@zeppos/zml/kpay/app'
import { kpayConfig } from './shared/kpay-config'

if (kpayConfig.id) {
  BaseApp.use(appPlugin, { ...kpayConfig, dialogPath: 'page/kpay/index' })
}

App(BaseApp())
