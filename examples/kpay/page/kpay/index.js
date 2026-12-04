import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/kpay/page'

BasePage.use(pagePlugin)
Page(BasePage({ kpayDialog: true }))
