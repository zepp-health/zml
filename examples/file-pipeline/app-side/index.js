import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/file-pipeline/side'

BaseSideService.use(sidePlugin)
AppSideService(BaseSideService())
