import { requireAppGlobalData } from '../utils.js'
export function pagePlugin(opts) {
  return {
    onInit() {
      const fileTransferLib = (this._fileTransferLib =
        requireAppGlobalData('fileTransferLib'))
      this._onReceivedFile = this.onReceivedFile?.bind(this)
      fileTransferLib.onFile(this._onReceivedFile)
    },
    onDestroy() {
      if (this._onReceivedFile) {
        this._fileTransferLib?.offFile(this._onReceivedFile)
      }
      this._onReceivedFile = null
      this._fileTransferLib = null
    },
    sendFile(path, opts) {
      return (
        this._fileTransferLib || requireAppGlobalData('fileTransferLib')
      ).sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

pagePlugin.pluginId = 'zml.file-transfer'
