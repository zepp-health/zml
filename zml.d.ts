type Optional<F> = F extends (arg: infer P) => infer R ? (arg?: P) => R : F
type OptionalInterface<T> = { [K in keyof T]: Optional<T[K]> }

type ZmlMessage = string | ArrayBuffer | ArrayBufferView | Record<string, any>
type ZmlDataType = 'bin' | 'text' | 'json' | 'empty'

type ZmlPluginFactory<T extends any[]> = ((
  instance: any,
  ...args: T
) => any) & {
  pluginId?: string
  requires?: readonly string[]
}

interface ZmlPlugins {
  /** Registers on this host. Both overloads return the same host for chaining. */
  use<T extends any[]>(factory: ZmlPluginFactory<T>, ...args: T): this
  use(mixin: Record<string, any>): this
}

interface InstanceMethod {
  log(...args: any[]): void
  debug(...args: any[]): void
  error(...args: any[]): void
  sendFile: (path: string, opts?: Record<string, unknown>) => any
  download: (url: string, opts?: Record<string, string>) => any
  httpRequest: <T = any>(data: {
    url: string
    method: string
    headers?: Record<string, string>
    body?: Record<string, string>
    timeout?: number
  }) => Promise<{
    status: number
    statusText: string
    headers: Record<string, any>
    body: T
  }>

  fetch: <T>(data: {
    url: string
    method: string
    headers?: Record<string, string>
    body?: Record<string, string>
    timeout?: number
  }) => Promise<T>

  request: <T>(
    data: ZmlMessage,
    opts?: {
      timeout?: number
      contentType?: ZmlDataType
      dataType?: ZmlDataType
    },
  ) => Promise<T>

  call: (data: ZmlMessage) => Promise<void>
}

interface CallBackInterface {
  onInputFile: (event: {
    filePath: string
    fileName?: string
    params?: unknown
  }) => void
  onReceivedFile: (fileObj: any) => void
  onRequest: (
    req: { method: string; params: Record<string, any> },
    res: (error: any, data?: any, opts?: { dataType?: ZmlDataType }) => void,
  ) => any
  onCall: (data: { method: string; params: Record<string, any> }) => any
  onSettingsChange: (value: {
    key: string | null
    newValue: any
    oldValue: any
  }) => any
}

type AnyFunction = (options: string) => any
declare module '@zeppos/zml/base-app' {
  type Instance<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = OptionalInterface<ILifeCycle> &
    Omit<InstanceMethod, 'fetch' | 'download'> &
    Data<TData> &
    TCustom

  type Options<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = (TCustom &
    Partial<Data<TData>> &
    Partial<ILifeCycle> &
    Partial<Omit<CallBackInterface, 'onSettingsChange' | 'onInputFile'>>) &
    ThisType<Instance<TData, TCustom>>

  interface ILifeCycle {
    onCreate: AnyFunction
    onDestroy: AnyFunction
  }

  interface Data<D extends DataOption> {
    _options: this
    globalData: D & {
      messaging: any
    }
  }

  type DataOption = Record<string, any>
  type CustomOption = Record<string, any>

  interface Constructor extends ZmlPlugins {
    <TData extends DataOption, TCustom extends CustomOption>(
      options?: Options<TData, TCustom>,
    ): any
  }

  let BaseApp: Constructor
}

declare module '@zeppos/zml/base-page' {
  type Instance<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = OptionalInterface<ILifeCycle> &
    Partial<ZmlFilePipelinePage> &
    Omit<InstanceMethod, 'fetch' | 'download'> &
    Data<TData> &
    TCustom

  type Options<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = (TCustom &
    Partial<Data<TData>> &
    Partial<ILifeCycle> &
    Partial<Omit<CallBackInterface, 'onSettingsChange' | 'onInputFile'>>) &
    ThisType<Instance<TData, TCustom>>
  interface ILifeCycle {
    onInit: AnyFunction
    onResume: AnyFunction
    build: AnyFunction
    onPause: AnyFunction
    onDestroy: AnyFunction
  }

  type DataOption = Record<string, any>
  type CustomOption = Record<string, any>

  interface Data<D extends DataOption> {
    _options: this
    state: D
  }

  interface Constructor extends ZmlPlugins {
    <TData extends DataOption, TCustom extends CustomOption>(
      options?: Options<TData, TCustom>,
    ): any
  }

  let BasePage: Constructor
}

declare module '@zeppos/zml/base-side' {
  type Instance<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = OptionalInterface<ILifeCycle> &
    Omit<InstanceMethod, 'httpRequest'> &
    IConvertLib &
    Data<TData> &
    TCustom

  type Options<
    TData extends DataOption,
    TCustom extends CustomOption,
  > = (TCustom &
    Partial<Data<TData>> &
    Partial<ILifeCycle> &
    Partial<CallBackInterface>) &
    ThisType<Instance<TData, TCustom>>
  interface ILifeCycle {
    onInit: AnyFunction
    onRun: AnyFunction
    onDestroy: AnyFunction
  }

  type DataOption = Record<string, any>
  type CustomOption = Record<string, any>

  interface Data<D extends DataOption> {
    state: D
    settings: ISettingsLib
  }

  interface Constructor extends ZmlPlugins {
    <TData extends DataOption, TCustom extends CustomOption>(
      options?: Options<TData, TCustom>,
    ): any
  }

  let BaseSideService: Constructor

  interface ISettingsLib {
    onChange(cb: CallBackInterface['onSettingsChange']): this
    offChange(cb?: CallBackInterface['onSettingsChange']): this
    getItem(i: string): any
    setItem(i: string, v: any): any
    clear(): void
    removeItem(i: string): void
    getAll(): any
  }

  let settingsLib: ISettingsLib

  interface IConvertLib {
    convert(opts: any): Promise<any>
  }

  let convertLib: IConvertLib
}

declare module '@zeppos/zml/3.0/module/global/plugin/app' {
  export const appPlugin: ZmlPluginFactory<[]>
}

declare module '@zeppos/zml/3.0/module/global/plugin/page' {
  export const pagePlugin: ZmlPluginFactory<[]>
}

declare module '@zeppos/zml/metrics' {
  interface Dimension {
    [Symbol.toPrimitive](hint: string): string | number
  }
  export function dp(value: number): Dimension
  export function sp(value: number): Dimension
}

interface ZmlBareHost<Hook extends string> extends ZmlPlugins {
  <T extends Record<string, any>>(
    options?: T,
  ): T & Record<Hook, (...args: any[]) => void>
}
type ZmlMerge = <T extends object, S extends object>(
  target: T,
  source: S,
) => T & S

declare module '@zeppos/zml/base/base-app' {
  export const BaseApp: ZmlBareHost<'onCreate' | 'onDestroy'>
  export const merge: ZmlMerge
}
declare module '@zeppos/zml/base/base-page' {
  export const BasePage: ZmlBareHost<
    'onInit' | 'onResume' | 'onPause' | 'build' | 'onDestroy'
  >
  export const merge: ZmlMerge
}
declare module '@zeppos/zml/base/base-side' {
  export const BaseSideService: ZmlBareHost<'onInit' | 'onRun' | 'onDestroy'>
  export const merge: ZmlMerge
}

declare module '@zeppos/zml/3.0/module/qs/index' {
  type Value = string | Value[] | { [key: string]: Value }
  export function parse(query: string): Record<string, Value>
  export function stringify(params: Record<string, unknown>): string
}

interface ZmlServiceHandle {
  url: string
  readonly isRunning: boolean
  onMessage: ((event: any) => void) | null
  postMessage(data: unknown): void
  postEvent(params: Record<string, unknown>, cb?: ZmlServiceCallback): void
  start(params?: Record<string, unknown>, cb?: ZmlServiceCallback): void
  stop(params?: Record<string, unknown>, cb?: ZmlServiceCallback): void
}
type ZmlServiceCallback = (info: {
  error?: Error
  file?: string
  result?: boolean
}) => void
interface ZmlServiceManager {
  onMessage: ZmlServiceHandle['onMessage']
  instance(url: string): ZmlServiceHandle
  postMessage(data: unknown): void
  offMessage(): void
  stopAll(): void
}

declare module '@zeppos/zml/3.0/module/app-service/plugin/app' {
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlPluginFactory<[]>
}
declare module '@zeppos/zml/3.0/module/app-service/plugin/page' {
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlPluginFactory<[]>
  export const BgService: ZmlServiceManager
}
declare module '@zeppos/zml/3.0/module/app-service/plugin/app-service' {
  export const API_LEVEL: '3.0'
  export const appServicePlugin: ZmlPluginFactory<[file?: string]>
  export const BgService: ZmlServiceManager
}

interface ZmlDisposable {
  __$dispose(): void
}
interface ZmlDisposer extends ZmlDisposable {
  readonly disposed: boolean
  checkIfDisposed(): void
  registerForDispose(...resources: ZmlDisposable[]): void
  unregisterForDispose(resource: ZmlDisposable): void
}

declare module '@zeppos/zml/3.0/module/disposable/index' {
  export const Disposable: {
    readonly dispose: '__$dispose'
    readonly DisposedError: new (message?: string) => Error
    safeDispose(resource: unknown): unknown
    safeDisposeAll(resources: Iterable<unknown>): unknown[]
    create(release: () => void): ZmlDisposable
    checkDisposed(resource: { disposed: boolean }): void
  }
  export function IDisposable<T extends new (...args: any[]) => object>(
    ctor: T,
  ): new (...args: ConstructorParameters<T>) => InstanceType<T> & ZmlDisposer
  export function getAppDisposer(): ZmlDisposer | undefined
  export function getModuleDisposer(): ZmlDisposer | undefined
}
declare module '@zeppos/zml/3.0/module/disposable/plugin/app' {
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlPluginFactory<[]>
  export {
    Disposable,
    getAppDisposer,
  } from '@zeppos/zml/3.0/module/disposable/index'
}
declare module '@zeppos/zml/3.0/module/disposable/plugin/page' {
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlPluginFactory<[]>
  export {
    Disposable,
    getModuleDisposer,
  } from '@zeppos/zml/3.0/module/disposable/index'
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/app' {
  export const API_LEVEL: '1.0'
  export const appPlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/page' {
  export const API_LEVEL: '1.0'
  export const pagePlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/side' {
  export const API_LEVEL: '1.0'
  export const messagingPlugin: ZmlPluginFactory<[]>
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/app' {
  export const API_LEVEL: '2.0'
  export const appPlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/page' {
  export const API_LEVEL: '2.0'
  export const pagePlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/side' {
  export const API_LEVEL: '2.0'
  export const messagingPlugin: ZmlPluginFactory<[]>
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/app' {
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/page' {
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlPluginFactory<[]>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/side' {
  export const API_LEVEL: '3.0'
  export const messagingPlugin: ZmlPluginFactory<[]>
}

interface ZmlKPayConfig {
  id: number | string
  trialEnabled?: boolean
  testMode?: boolean
}
interface ZmlKPay {
  isLicensed(): boolean
  /** By default resolves on acceptance. waitForCode waits for the code or a confirmed license. */
  startPurchase(options?: { waitForCode?: boolean }): Promise<void>
}

declare module '@zeppos/zml/kpay/app' {
  export const appPlugin: ZmlPluginFactory<[config: ZmlKPayConfig & { dialogPath: string }]>
}
declare module '@zeppos/zml/kpay/page' {
  export const pagePlugin: ZmlPluginFactory<[]>
  export function getKPay(): ZmlKPay
}
declare module '@zeppos/zml/kpay/side' {
  export const sidePlugin: ZmlPluginFactory<[config: ZmlKPayConfig]>
}

interface ZmlFilePipelinePage {
  /** Available after registering both file-pipeline plugins. Resolves to the received watch path. */
  downloadFile(url: string, options?: { convertImage?: boolean; timeout?: number }): Promise<string>
}

declare module '@zeppos/zml/file-pipeline/page' {
  export const pagePlugin: ZmlPluginFactory<[]>
}

declare module '@zeppos/zml/file-pipeline/side' {
  export const sidePlugin: ZmlPluginFactory<[]>
}
