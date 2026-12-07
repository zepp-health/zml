import { subscribeLaunchEvent } from '../launch-event.ts'
import { fileSystem, type InputFileEvent } from './file-system.ts'

export interface FileSystemPluginHost {
  onInputFile?:
    | ((this: FileSystemPluginHost, event: InputFileEvent) => void)
    | undefined
  _releaseInputFile?: (() => void) | null | undefined
}

export function fileSystemPlugin() {
  return {
    onInit(this: FileSystemPluginHost): void {
      if (!this.onInputFile) return
      this._releaseInputFile = subscribeLaunchEvent<InputFileEvent>(
        'inputFile',
        this.onInputFile.bind(this),
        fileSystem.onInputFile,
        fileSystem.offInputFile,
      )
    },
    onDestroy(this: FileSystemPluginHost): void {
      this._releaseInputFile?.()
      this._releaseInputFile = null
    },
  }
}

export const API_LEVEL = __API_LEVEL__

fileSystemPlugin.pluginId = 'zml.file-system'
