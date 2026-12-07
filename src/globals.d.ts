// Globals injected by the Zepp OS runtime or the build.

interface ZosLogger {
  log(...args: unknown[]): void
  debug(...args: unknown[]): void
  info(...args: unknown[]): void
  warn(...args: unknown[]): void
  error(...args: unknown[]): void
  scope?: string
}

interface ZosLoggerFactory {
  getLogger(name: string): ZosLogger
}

interface ZosDeviceInfo {
  width: number
  height: number
  deviceSource?: number | string
  [key: string]: unknown
}

interface ZosPackageInfo {
  appId: number
  name?: string
  version?: string
  [key: string]: unknown
}

interface ZosFontSizeInfo {
  DPIFactor?: number
  [key: string]: unknown
}

interface ZosAppModule {
  getPackageInfo(): ZosPackageInfo
  gotoPage?(params: Record<string, unknown>): void
  onMessage(event: string, cb: (...args: unknown[]) => void): boolean | void
  offMessage(event: string, cb: (...args: unknown[]) => void): void
  postMessage(event: string, value?: unknown): boolean | void
  queryPermission(opts: { permissions: unknown }): unknown
  requestPermission(opts: {
    permissions: unknown
    callback: (results: unknown) => void
  }): number
}

interface ZosUIWidget {
  setProperty(prop: unknown, value: unknown): void
  [key: string]: unknown
}

interface ZosUIModule {
  sp?(value: number): number
  widget: {
    TEXT: unknown
    [key: string]: unknown
  }
  prop: {
    TEXT: unknown
    [key: string]: unknown
  }
  align: {
    CENTER_H: unknown
    CENTER_V: unknown
    [key: string]: unknown
  }
  text_style: {
    WRAP: unknown
    [key: string]: unknown
  }
  createWidget(type: unknown, opts: Record<string, unknown>): ZosUIWidget
}

interface ZosSettingModule {
  getDeviceInfo(): ZosDeviceInfo
  getFontSizeInfo?(): ZosFontSizeInfo | undefined
  getLanguage?(): number
}

interface ZosBleModule {
  connectStatus(): boolean
  addListener(cb: (status: boolean) => void): void
  removeListener?(cb: (status: boolean) => void): void
  createConnect(
    cb: (
      index: number,
      data: ArrayBuffer | ArrayBufferView,
      size: number,
    ) => void,
  ): void
  disConnect(): void
  send(buf: ArrayBuffer, size: number): boolean | number | void
}

interface ZosTransferFileInstance {
  inbox: {
    getNextFile(): unknown
    on(event: string, listener: () => void): unknown
    off(event: string, listener: () => void): unknown
  }
  outbox?: {
    enqueueFile(path: string, opts?: unknown): unknown
  }
}

type ZosTransferFileConstructor = new () => ZosTransferFileInstance

interface ZosEventBusInstance {
  on(type: string, cb: (...args: unknown[]) => void): void
  off(type: string, cb?: (...args: unknown[]) => void): void
  emit(type: string, ...args: unknown[]): void
  once?(type: string, cb: (...args: unknown[]) => void): void
  clear?(): void
  count?(type: string): number
}

type ZosEventBusConstructor = new () => ZosEventBusInstance

interface ZosTimerModule {
  setTimeout: typeof globalThis.setTimeout
  clearTimeout: typeof globalThis.clearTimeout
}

interface ZosRouterModule {
  push(params: Record<string, unknown>): void
  back(): void
  exit(): void
}

interface ZosInteractionModule {
  showToast(opts: { content: string }): void
  onGesture(opts: { callback: (event: number) => boolean | void }): void
  offGesture(): void
  GESTURE_RIGHT: number
  [key: string]: unknown
}

interface ZosStorageModule {
  localStorage: {
    getItem(key: string, defaultValue?: unknown): unknown
    setItem(key: string, value: unknown): void
    removeItem?(key: string): void
  }
}

interface ZosAppServiceModule {
  start(opts: Record<string, unknown>): unknown
  stop(opts: Record<string, unknown>): unknown
  exit?(): void
  getAllAppServices?(): string[]
  [key: string]: unknown
}

type ZosQsValue = string | ZosQsValue[] | { [key: string]: ZosQsValue }

interface ZosUtilsModule {
  log: ZosLoggerFactory
  EventBus: ZosEventBusConstructor
  px(value: number): number
  qs: {
    parse(query: string): Record<string, ZosQsValue>
    stringify?(params: Record<string, unknown>): string
  }
}

interface ZosI18nModule {
  getText(key: string): string
}

interface ZosDeviceModule {
  getDeviceInfo(): ZosDeviceInfo
}

interface ZosModuleMap {
  '@zos/app': ZosAppModule
  '@zos/app-service': ZosAppServiceModule
  '@zos/ble': ZosBleModule
  '@zos/ble/TransferFile': ZosTransferFileConstructor | undefined
  '@zos/device': ZosDeviceModule
  '@zos/i18n': ZosI18nModule
  '@zos/interaction': ZosInteractionModule
  '@zos/router': ZosRouterModule
  '@zos/settings': ZosSettingModule
  '@zos/storage': ZosStorageModule
  '@zos/timer': ZosTimerModule
  '@zos/ui': ZosUIModule
  '@zos/utils': ZosUtilsModule
}

interface ZosRequire {
  <K extends keyof ZosModuleMap>(name: K): ZosModuleMap[K]
  (name: string): Record<string, unknown>
}

interface ZosPeerSocket {
  addListener(event: string, cb: (...args: unknown[]) => void): void
  removeListener(event: string, cb: (...args: unknown[]) => void): void
  send(data: ArrayBuffer): boolean | void
  sendShake(): void
  sendClose?(): void
}

interface ZosMessagingGlobal {
  peerSocket: ZosPeerSocket
}

interface ZosAppRuntimeInstance {
  port2?: number
  $m?: Record<string, unknown>
  _options?: {
    globalData?: Record<string, unknown>
  }
  globalData?: Record<string, unknown>
}

interface ZosSideFS {
  removeFile(path: string): Promise<unknown> | unknown
  on?(event: string, cb: (...args: unknown[]) => void): void
  off?(event: string, cb: (...args: unknown[]) => void): void
  [key: string]: unknown
}

interface ZosSideImage {
  convert?(opts: Record<string, unknown>): Promise<unknown>
  [key: string]: unknown
}

interface ZosScopedGlobals {
  _$mgr$_?: Record<string, Record<string, unknown> | undefined>
  [key: string]: unknown
}

interface ZosRuntimeApp {
  pid: string
  __globals__: {
    gettext?: (key: string) => string
    __scopedGlobals__: ZosScopedGlobals
  }
}

interface ZosRuntimeModule {
  id: string
  __globals__?: Record<string, unknown>
}

interface ZosDeviceRuntimeCore {
  Buffer: typeof Buffer
  HmLogger: ZosLoggerFactory
}

declare const hmApp: ZosAppModule
declare const hmUI: ZosUIModule
declare const hmSetting: ZosSettingModule
declare const hmFS: Record<string, unknown>
declare const hmBle: ZosBleModule
declare const messaging: ZosMessagingGlobal
declare const Logger: ZosLoggerFactory
declare const setting: ZosSettingModule
declare const ui: ZosUIModule
declare const px: (value: number) => number
declare const image: ZosSideImage
declare const fs: ZosSideFS
declare const getApp: () => ZosAppRuntimeInstance | undefined
declare const DeviceRuntimeCore: ZosDeviceRuntimeCore
declare const __$$R$$__: ZosRequire
declare const __$$app$$__: ZosRuntimeApp
declare const __$$module$$__: ZosRuntimeModule
declare const __DEBUG__: boolean
declare const __API_LEVEL__: string
