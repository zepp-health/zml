import { getFileTransfer } from '../../common/file-transfer.ts'
import { _r } from '../../../shared/platform.ts'

const TransferFile = _r('@zos/ble/TransferFile')
export const fileTransferLib = getFileTransfer(
  typeof TransferFile === 'function' ? new TransferFile() : undefined,
)
