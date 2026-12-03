import { fileTransferLib } from './side-file-transfer.js'

export function fileTransferPlugin() {
  return {
    onInit() {
      this._releaseFileTransfer = fileTransferLib.acquire(
        this.onReceivedFile?.bind(this),
      )
    },
    onDestroy() {
      this._releaseFileTransfer?.()
      this._releaseFileTransfer = null
    },
    sendFile(path, opts) {
      return fileTransferLib.sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

fileTransferPlugin.pluginId = 'zml.file-transfer'
