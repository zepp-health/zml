import { BasePage } from './base-page.ts'
import { pagePlugin as globalPlugin } from './global/page-plugin.ts'
import { pagePlugin as messagingPlugin } from './messaging/page-plugin.ts'
import { pagePlugin as fileTransferPlugin } from './file-transfer/page-plugin.ts'

BasePage.use(globalPlugin).use(messagingPlugin).use(fileTransferPlugin)

export { BasePage }
