import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/kpay/side'
import { kpayConfig } from '../shared/kpay-config'

if (kpayConfig.id) BaseSideService.use(sidePlugin, kpayConfig)

AppSideService(BaseSideService())
