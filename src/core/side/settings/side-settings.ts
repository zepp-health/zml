export interface SettingsChangeEvent {
  key?: string | null | undefined
  newValue?: unknown
  oldValue?: unknown
  [key: string]: unknown
}

export type SettingsListener = (event: SettingsChangeEvent) => void

interface NativeSettingsStorage {
  addListener(event: 'change', cb: SettingsListener): unknown
  removeListener(event: 'change', cb: SettingsListener | undefined): unknown
  getItem(key: string): unknown
  setItem(key: string, value: unknown): unknown
  clear(): unknown
  removeItem(key: string): void
  toObject(): Record<string, unknown>
}

interface NativeSettingsGlobal {
  settingsStorage: NativeSettingsStorage
}

declare const settings: NativeSettingsGlobal

export const settingsLib = {
  onChange(cb?: SettingsListener) {
    if (!cb) return this
    settings.settingsStorage.addListener('change', cb)
    return this
  },
  offChange(cb?: SettingsListener) {
    settings.settingsStorage.removeListener('change', cb)
    return this
  },
  getItem(i: string): unknown {
    return settings.settingsStorage.getItem(i)
  },
  setItem(i: string, value: unknown): unknown {
    return settings.settingsStorage.setItem(i, value)
  },
  clear(): unknown {
    return settings.settingsStorage.clear()
  },
  removeItem(i: string): void {
    settings.settingsStorage.removeItem(i)
  },
  getAll(): Record<string, unknown> {
    return settings.settingsStorage.toObject()
  },
}

export type SettingsLib = typeof settingsLib
