import { BaseSideService } from './base-side-service.ts'
import { messagingPlugin } from './messaging/messaging-plugin.ts'
import { fileTransferPlugin } from './file-transfer/file-transfer-plugin.ts'
import { fileSystemPlugin } from './file-system/file-system-plugin.ts'
import { downloadPlugin } from './download/download-plugin.ts'
import {
  convertPlugin,
  convertLib,
} from './convert-image/convert-image-plugin.ts'
import { settingsLib } from './settings/settings-plugin.ts'

BaseSideService.use(messagingPlugin)
  .use(fileTransferPlugin)
  .use(fileSystemPlugin)
  .use(downloadPlugin)
  .use(convertPlugin)

export { BaseSideService, convertLib, settingsLib }
