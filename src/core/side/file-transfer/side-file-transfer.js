import { getFileTransfer } from '../../common/file-transfer.js'

export const fileTransferLib = getFileTransfer(
  typeof transferFile !== 'undefined' ? transferFile : undefined,
)
