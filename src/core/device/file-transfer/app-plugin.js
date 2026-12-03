import { fileTransferLib } from './device-file-transfer.js'

const owners = new WeakMap()

export function appPlugin() {
  let globalData
  return {
    onCreate() {
      globalData = this.globalData
      this._releaseFileTransfer = fileTransferLib.acquire(
        this.onReceivedFile?.bind(this),
      )
      owners.set(globalData, (owners.get(globalData) || 0) + 1)
      globalData.fileTransferLib = fileTransferLib
    },
    onDestroy() {
      if (!this._releaseFileTransfer) return
      try {
        this._releaseFileTransfer()
      } finally {
        this._releaseFileTransfer = null
        const remaining = owners.get(globalData) - 1
        if (remaining) owners.set(globalData, remaining)
        else {
          owners.delete(globalData)
          if (globalData.fileTransferLib === fileTransferLib)
            delete globalData.fileTransferLib
        }
        globalData = undefined
      }
    },
    sendFile(path, opts) {
      return fileTransferLib.sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.file-transfer'
