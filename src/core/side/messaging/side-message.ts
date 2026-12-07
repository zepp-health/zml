import { MessageBuilder } from '../../../shared/message.ts'
import { wrapperMessage } from '../../common/message.ts'

const messageBuilder = new MessageBuilder()

export const messaging = wrapperMessage(messageBuilder)
