import { fileTransferLib } from './side-file-transfer.ts'

export interface FileTransferPluginHost {
  onReceivedFile?:
    | ((this: FileTransferPluginHost, file: unknown) => void)
    | undefined
  _releaseFileTransfer?: (() => void) | null | undefined
}

export function fileTransferPlugin() {
  return {
    onInit(this: FileTransferPluginHost): void {
      this._releaseFileTransfer = this.onReceivedFile
        ? fileTransferLib.acquire(this.onReceivedFile.bind(this))
        : fileTransferLib.acquire()
    },
    onDestroy(this: FileTransferPluginHost): void {
      this._releaseFileTransfer?.()
      this._releaseFileTransfer = null
    },
    sendFile(path: string, opts: Record<string, unknown> = {}): unknown {
      return fileTransferLib.sendFile(path, opts)
    },
  }
}

export const API_LEVEL = __API_LEVEL__

fileTransferPlugin.pluginId = 'zml.file-transfer'
