import { getFileTransfer } from '../../common/file-transfer.js'
import { _r } from '../../../shared/platform.js'

const TransferFile = _r('@zos/ble/TransferFile')
export const fileTransferLib = getFileTransfer(
  typeof TransferFile === 'function' ? new TransferFile() : undefined,
)
