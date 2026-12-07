import { BaseApp } from './base-app.ts'
import { appPlugin as globalPlugin } from './global/app-plugin.ts'
import { appPlugin as messagingPlugin } from './messaging/app-plugin.ts'
import { appPlugin as fileTransferPlugin } from './file-transfer/app-plugin.ts'

BaseApp.use(globalPlugin).use(messagingPlugin).use(fileTransferPlugin)

export { BaseApp }
