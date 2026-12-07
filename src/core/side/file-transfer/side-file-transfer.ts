import {
  getFileTransfer,
  type FileTransfer,
} from '../../common/file-transfer.ts'

declare const transferFile: FileTransfer | undefined

export const fileTransferLib = getFileTransfer(
  typeof transferFile !== 'undefined' ? transferFile : undefined,
)
