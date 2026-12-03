import { subscribeLaunchEvent } from '../launch-event.js'
import { fileSystem } from './file-system.js'

export function fileSystemPlugin() {
  return {
    onInit() {
      if (!this.onInputFile) return
      this._releaseInputFile = subscribeLaunchEvent(
        'inputFile',
        this.onInputFile.bind(this),
        fileSystem.onInputFile,
        fileSystem.offInputFile,
      )
    },
    onDestroy() {
      this._releaseInputFile?.()
      this._releaseInputFile = null
    },
  }
}

export const API_LEVEL = __API_LEVEL__

fileSystemPlugin.pluginId = 'zml.file-system'
