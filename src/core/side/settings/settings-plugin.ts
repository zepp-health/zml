import { subscribeLaunchEvent } from '../launch-event.ts'
import {
  settingsLib,
  type SettingsChangeEvent,
  type SettingsLib,
} from './side-settings.ts'

export interface SettingsPluginHost {
  settings?: SettingsLib | undefined
  onSettingsChange?:
    | ((this: SettingsPluginHost, event: SettingsChangeEvent) => void)
    | undefined
  _releaseSettings?: (() => void) | null | undefined
}

export function settingsPlugin() {
  return {
    onInit(this: SettingsPluginHost): void {
      this.settings = settingsLib
      if (!this.onSettingsChange) return
      this._releaseSettings = subscribeLaunchEvent<SettingsChangeEvent>(
        'settingsChanged',
        this.onSettingsChange.bind(this),
        settingsLib.onChange,
        settingsLib.offChange,
      )
    },
    onDestroy(this: SettingsPluginHost): void {
      this._releaseSettings?.()
      this._releaseSettings = null
    },
  }
}

export { settingsLib }

export const API_LEVEL = __API_LEVEL__

settingsPlugin.pluginId = 'zml.settings'
