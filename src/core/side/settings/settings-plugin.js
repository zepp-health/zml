import { subscribeLaunchEvent } from '../launch-event.js'
import { settingsLib } from './side-settings.js'

export function settingsPlugin() {
  return {
    onInit() {
      this.settings = settingsLib
      if (!this.onSettingsChange) return
      this._releaseSettings = subscribeLaunchEvent(
        'settingsChanged',
        this.onSettingsChange.bind(this),
        settingsLib.onChange,
        settingsLib.offChange,
      )
    },
    onDestroy() {
      this._releaseSettings?.()
      this._releaseSettings = null
    },
  }
}

export { settingsLib }

export const API_LEVEL = __API_LEVEL__

settingsPlugin.pluginId = 'zml.settings'
