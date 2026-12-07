import { MessageBuilder } from '../../../shared/message.ts'
import { wrapperMessage } from '../../common/message.ts'
import { getPackageInfo } from '../../common/common.ts'

const appDevicePort = 20

const appSidePort = 0

export function createDeviceMessage() {
  const messageBuilder = new MessageBuilder({
    appId: getPackageInfo!().appId,
    appDevicePort,
    appSidePort,
  })

  return wrapperMessage(messageBuilder)
}
