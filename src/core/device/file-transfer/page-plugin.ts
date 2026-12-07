import { requireAppGlobalData } from '../utils.ts'
import type { fileTransferLib as DeviceFileTransferLib } from './device-file-transfer.ts'

type FileListener = (file: unknown) => void
type FileTransferLibLike = typeof DeviceFileTransferLib

interface FileTransferPageHost {
  _fileTransferLib?: FileTransferLibLike | null
  _onReceivedFile?: FileListener | null
  onReceivedFile?: FileListener
}

export function pagePlugin(_opts?: Record<string, unknown>) {
  return {
    onInit(this: FileTransferPageHost) {
      const fileTransferLib = (this._fileTransferLib =
        requireAppGlobalData<FileTransferLibLike>('fileTransferLib'))
      this._onReceivedFile = this.onReceivedFile?.bind(this) ?? null
      fileTransferLib.onFile(this._onReceivedFile ?? undefined)
    },
    onDestroy(this: FileTransferPageHost) {
      if (this._onReceivedFile) {
        this._fileTransferLib?.offFile(this._onReceivedFile)
      }
      this._onReceivedFile = null
      this._fileTransferLib = null
    },
    sendFile(this: FileTransferPageHost, path: string, opts?: unknown) {
      return (
        this._fileTransferLib ||
        requireAppGlobalData<FileTransferLibLike>('fileTransferLib')
      ).sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

pagePlugin.pluginId = 'zml.file-transfer'
