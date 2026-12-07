import { fileTransferLib } from './device-file-transfer.ts'

type FileListener = (file: unknown) => void

interface FileTransferAppHost {
  globalData: {
    fileTransferLib?: typeof fileTransferLib
    [key: string]: unknown
  }
  onReceivedFile?: FileListener
  _releaseFileTransfer?: (() => void) | null
}

const owners = new WeakMap<object, number>()

export function appPlugin() {
  let globalData: FileTransferAppHost['globalData'] | undefined
  return {
    onCreate(this: FileTransferAppHost) {
      globalData = this.globalData
      this._releaseFileTransfer = fileTransferLib.acquire(
        this.onReceivedFile?.bind(this),
      )
      const owner = (globalData = this.globalData)
      owners.set(owner, (owners.get(owner) || 0) + 1)
      owner.fileTransferLib = fileTransferLib
    },
    onDestroy(this: FileTransferAppHost) {
      if (!this._releaseFileTransfer) return
      try {
        this._releaseFileTransfer()
      } finally {
        this._releaseFileTransfer = null
        const owner = globalData
        if (owner) {
          const remaining = (owners.get(owner) ?? 0) - 1
          if (remaining) owners.set(owner, remaining)
          else {
            owners.delete(owner)
            if (owner.fileTransferLib === fileTransferLib)
              delete owner.fileTransferLib
          }
        }
        globalData = undefined
      }
    },
    sendFile(this: FileTransferAppHost, path: string, opts?: unknown) {
      return fileTransferLib.sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.file-transfer'
