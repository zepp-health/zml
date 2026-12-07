declare module '@zeppos/zml/types' {
  export type EmptyObject = Record<never, never>

  const ZML_FORBIDDEN_OPTION: unique symbol
  export type ZmlForbiddenOption<Reason extends string> = {
    readonly [ZML_FORBIDDEN_OPTION]: Reason
  }

  export type ZmlPluginHost = 'app' | 'page' | 'side'

  export type ZmlPluginFactory<
    Args extends unknown[] = [],
    Host extends ZmlPluginHost = ZmlPluginHost,
  > = ((instance: never, ...args: Args) => unknown) & {
    readonly __zmlHost?: Host | undefined
    pluginId?: string | undefined
    requires?: readonly string[] | undefined
  }

  export type ZmlBuiltinPluginFactory<
    Host extends ZmlPluginHost,
    Args extends unknown[] = [],
  > = ((instance: never, ...args: Args) => unknown) & {
    readonly __zmlHost: Host
    pluginId?: string | undefined
    requires?: readonly string[] | undefined
  }

  export interface ZmlPlugins<Host extends ZmlPluginHost> {
    /** Registers a plugin factory on this host. Returns the same host for chaining. */
    use<Args extends unknown[]>(
      factory: ((instance: never, ...args: Args) => unknown) & {
        readonly __zmlHost?: Host | undefined
        pluginId?: string | undefined
        requires?: readonly string[] | undefined
      },
      ...args: Args
    ): this
    /** Registers a plain object mixin on this host. Returns the same host for chaining. */
    use<M extends object>(
      mixin: M extends (...args: never[]) => unknown ? never : M,
    ): this
  }

  export type ZmlMessage =
    | string
    | ArrayBuffer
    | ArrayBufferView
    | Record<string, unknown>

  export type ZmlDataType = 'bin' | 'text' | 'json' | 'empty'

  export type ZmlHttpMethod =
    | 'GET'
    | 'POST'
    | 'PUT'
    | 'DELETE'
    | 'PATCH'
    | 'HEAD'
    | 'OPTIONS'
    | 'get'
    | 'post'
    | 'put'
    | 'delete'
    | 'patch'
    | 'head'
    | 'options'

  export type ZmlHttpBody =
    | string
    | Record<string, unknown>
    | ArrayBuffer
    | ArrayBufferView

  export interface ZmlHttpRequestOptions {
    url: string
    baseURL?: string
    method?: ZmlHttpMethod
    headers?: Record<string, string>
    body?: ZmlHttpBody
    timeout?: number
  }

  export interface ZmlHttpResponse<T = unknown> {
    status: number
    statusText: string
    headers: Record<string, string | string[] | undefined>
    body: T
  }

  export interface ZmlRequestOptions {
    timeout?: number
    contentType?: ZmlDataType
    dataType?: ZmlDataType
  }

  export interface ZmlRequestFn {
    (
      data: ZmlMessage,
      opts: ZmlRequestOptions & { dataType: 'text' },
    ): Promise<string>
    (
      data: ZmlMessage,
      opts: ZmlRequestOptions & { dataType: 'bin' | 'empty' },
    ): Promise<Uint8Array>
    <T = unknown>(
      data: ZmlMessage,
      opts?: ZmlRequestOptions & { dataType?: 'json' },
    ): Promise<T>
    <T = unknown>(data: ZmlMessage, opts?: ZmlRequestOptions): Promise<T>
  }

  export interface ZmlReply {
    (
      error: null | undefined,
      data?: unknown,
      opts?: { dataType?: ZmlDataType },
    ): void
    (error: Error | string | Record<string, unknown>): void
  }

  export interface ZmlRequest {
    method: string
    params?: Record<string, unknown>
    [key: string]: unknown
  }

  export interface ZmlCallPayload {
    method: string
    params?: Record<string, unknown>
    [key: string]: unknown
  }

  export interface ZmlLogger {
    log(...args: unknown[]): void
    debug(...args: unknown[]): void
    info(...args: unknown[]): void
    warn(...args: unknown[]): void
    error(...args: unknown[]): void
  }

  export interface ZmlLoggerMethods {
    logger: ZmlLogger
    log(...args: unknown[]): void
    debug(...args: unknown[]): void
    error(...args: unknown[]): void
  }

  export type ZmlTransferReadyState =
    | 'pending'
    | 'transferring'
    | 'transferred'
    | 'error'
    | 'canceled'

  export interface ZmlTransferChangeEvent {
    data?: {
      readyState?: ZmlTransferReadyState
      [key: string]: unknown
    }
    [key: string]: unknown
  }

  export interface ZmlTransferProgressEvent {
    data?: {
      loadedSize?: number
      fileSize?: number
      [key: string]: unknown
    }
    [key: string]: unknown
  }

  export interface ZmlTransferTask {
    filePath?: string
    fileName?: string
    params?: Record<string, unknown>
    readyState?: ZmlTransferReadyState
    errMsg?: string
    cancel?(): void
    on(event: 'change', cb: (event: ZmlTransferChangeEvent) => void): void
    on(event: 'progress', cb: (event: ZmlTransferProgressEvent) => void): void
    off(event: 'change', cb: (event: ZmlTransferChangeEvent) => void): void
    off(event: 'progress', cb: (event: ZmlTransferProgressEvent) => void): void
  }

  export type ZmlReceivedFile = ZmlTransferTask

  export interface ZmlInputFileEvent {
    filePath: string
    fileName?: string
    params?: unknown
  }

  export interface ZmlSettingsChangeEvent {
    key: string | null
    newValue: unknown
    oldValue: unknown
  }

  export interface ZmlDownloadOptions {
    headers?: Record<string, string>
    timeout?: number
    filePath?: string
    [key: string]: unknown
  }

  export interface ZmlDownloadResult {
    statusCode?: number
    filePath?: string
    tempFilePath?: string
    [key: string]: unknown
  }

  export interface ZmlDownloadTask {
    onSuccess?: (result: ZmlDownloadResult) => void
    onFail?: (error: { message?: string; [key: string]: unknown }) => void
    onComplete?: () => void
    onProgress?: (progress: {
      totalBytesWritten?: number
      totalBytesExpectedToWrite?: number
      [key: string]: unknown
    }) => void
    cancel(): void
  }

  export interface ZmlConvertOptions {
    filePath: string
    targetFilePath?: string
    timeout?: number
    [key: string]: unknown
  }

  export interface ZmlConvertResult {
    targetFilePath?: string
    [key: string]: unknown
  }

  export interface ZmlSettingsLib {
    onChange(cb: (event: ZmlSettingsChangeEvent) => unknown): this
    offChange(cb?: (event: ZmlSettingsChangeEvent) => unknown): this
    getItem<T = string>(key: string): T | null
    setItem(key: string, value: unknown): void
    clear(): void
    removeItem(key: string): void
    getAll(): Record<string, unknown>
  }

  export interface ZmlConvertLib {
    convert(opts: ZmlConvertOptions): Promise<ZmlConvertResult>
  }

  export interface ZmlMessagingBase {
    shakeTimeout: number
    requestTimeout: number
    onCall(cb?: (payload: unknown) => unknown): this
    offOnCall(cb?: (payload: unknown) => unknown): this
    onRequest(cb?: (req: unknown, res: ZmlReply) => unknown): this
    offOnRequest(cb?: (req: unknown, res: ZmlReply) => unknown): this
    registerRequestMethod(
      method: string,
      handler: (req: unknown, res: ZmlReply) => unknown,
    ): () => void
    request: ZmlRequestFn
    call(data: ZmlMessage): Promise<void>
    cancelAllRequest(): this
  }

  export interface ZmlDeviceMessaging extends ZmlMessagingBase {
    onBleChanged(cb?: (connected: boolean) => unknown): this
    offOnBleChanged(cb?: (connected: boolean) => unknown): this
    connect(): void
    disConnect(): this
  }

  export interface ZmlSideMessaging extends ZmlMessagingBase {
    start(): this
    stop(): this
  }

  export interface ZmlDeviceMethods extends ZmlLoggerMethods {
    messaging: ZmlDeviceMessaging
    sendFile(path: string, opts?: Record<string, unknown>): ZmlTransferTask
    httpRequest<T = unknown>(
      data: ZmlHttpRequestOptions,
      opts?: ZmlRequestOptions,
    ): Promise<ZmlHttpResponse<T>>
    request: ZmlRequestFn
    call(data: ZmlMessage): Promise<void>
  }

  export interface ZmlSideMethods extends ZmlLoggerMethods, ZmlConvertLib {
    messaging: ZmlSideMessaging
    sendFile(path: string, opts?: Record<string, unknown>): ZmlTransferTask
    download(url: string, opts?: ZmlDownloadOptions): ZmlDownloadTask
    fetch<T = unknown>(data: ZmlHttpRequestOptions): Promise<ZmlHttpResponse<T>>
    request: ZmlRequestFn
    call(data: ZmlMessage): Promise<void>
  }

  export interface ZmlDeviceCallbacks {
    onReceivedFile(file: ZmlReceivedFile): unknown
    onRequest(req: ZmlRequest, res: ZmlReply): unknown
    onCall(data: ZmlCallPayload): unknown
    onBleChanged(connected: boolean): unknown
  }

  export interface ZmlSideCallbacks {
    onInputFile(event: ZmlInputFileEvent): unknown
    onReceivedFile(file: ZmlReceivedFile): unknown
    onRequest(req: ZmlRequest, res: ZmlReply): unknown
    onCall(data: ZmlCallPayload): unknown
    onSettingsChange(event: ZmlSettingsChangeEvent): unknown
  }

  export interface ZmlAppLifecycle {
    onCreate(options?: unknown): unknown
    onDestroy(options?: unknown): unknown
  }

  export interface ZmlPageLifecycle {
    onInit(params?: string): unknown
    onResume(): unknown
    build(): unknown
    onPause(): unknown
    onDestroy(options?: unknown): unknown
    onEvent(params?: string): unknown
  }

  export interface ZmlSideLifecycle {
    onInit(options?: unknown): unknown
    onRun(options?: unknown): unknown
    onDestroy(options?: unknown): unknown
  }

  export interface ZmlAppForbiddenOptions {
    state?: ZmlForbiddenOption<'BaseApp does not accept state; use globalData instead'>
    onInit?: ZmlForbiddenOption<'BaseApp does not have onInit; use onCreate instead'>
    build?: ZmlForbiddenOption<'BaseApp does not have build (BasePage only)'>
    onResume?: ZmlForbiddenOption<'BaseApp does not have onResume (BasePage only)'>
    onPause?: ZmlForbiddenOption<'BaseApp does not have onPause (BasePage only)'>
    onRun?: ZmlForbiddenOption<'BaseApp does not have onRun (BaseSideService only)'>
    onEvent?: ZmlForbiddenOption<'BaseApp does not have onEvent (app-service BasePage only)'>
    onSettingsChange?: ZmlForbiddenOption<'BaseApp does not have onSettingsChange (BaseSideService only)'>
    onInputFile?: ZmlForbiddenOption<'BaseApp does not have onInputFile (BaseSideService only)'>
    kpayDialog?: ZmlForbiddenOption<'BaseApp does not accept kpayDialog (BasePage only)'>
    settings?: ZmlForbiddenOption<'BaseApp does not have settings (BaseSideService only)'>
    _options?: ZmlForbiddenOption<'_options is managed internally by ZML'>
  }

  export interface ZmlPageForbiddenOptions {
    globalData?: ZmlForbiddenOption<'BasePage does not accept globalData in options; use state instead'>
    onCreate?: ZmlForbiddenOption<'BasePage does not have onCreate; use onInit instead'>
    onRun?: ZmlForbiddenOption<'BasePage does not have onRun (BaseSideService only)'>
    onSettingsChange?: ZmlForbiddenOption<'BasePage does not have onSettingsChange (BaseSideService only)'>
    onInputFile?: ZmlForbiddenOption<'BasePage does not have onInputFile (BaseSideService only)'>
    settings?: ZmlForbiddenOption<'BasePage does not have settings (BaseSideService only)'>
    _options?: ZmlForbiddenOption<'_options is managed internally by ZML'>
  }

  export interface ZmlSideForbiddenOptions {
    globalData?: ZmlForbiddenOption<'BaseSideService does not accept globalData; use state instead'>
    onCreate?: ZmlForbiddenOption<'BaseSideService does not have onCreate; use onInit instead'>
    build?: ZmlForbiddenOption<'BaseSideService does not have build (BasePage only)'>
    onResume?: ZmlForbiddenOption<'BaseSideService does not have onResume (BasePage only)'>
    onPause?: ZmlForbiddenOption<'BaseSideService does not have onPause (BasePage only)'>
    onEvent?: ZmlForbiddenOption<'BaseSideService does not have onEvent (app-service BasePage only)'>
    onBleChanged?: ZmlForbiddenOption<'BaseSideService does not have onBleChanged (device only)'>
    kpayDialog?: ZmlForbiddenOption<'BaseSideService does not accept kpayDialog (BasePage only)'>
    settings?: ZmlForbiddenOption<'settings is injected by ZML on BaseSideService; do not pass it in options'>
    _options?: ZmlForbiddenOption<'_options is managed internally by ZML'>
  }

  export interface ZmlFilePipelinePage {
    /** Available after registering both file-pipeline plugins. Resolves to the received watch path. */
    downloadFile(
      url: string,
      options?: { convertImage?: boolean; timeout?: number },
    ): Promise<string>
  }

  export interface ZmlServiceParams {
    _u?: never
    _s?: never
    _a?: never
    [key: string]: unknown
  }

  export interface ZmlServiceCallbackInfo {
    error?: Error
    file?: string
    result?: boolean
  }

  export type ZmlServiceCallback = (info: ZmlServiceCallbackInfo) => void

  export interface ZmlServiceHandle {
    url: string
    readonly isRunning: boolean
    onMessage: ((event: unknown) => void) | null
    postMessage(data: unknown): void
    postEvent(params: ZmlServiceParams, cb?: ZmlServiceCallback): void
    start(params?: ZmlServiceParams, cb?: ZmlServiceCallback): void
    stop(params?: Record<string, unknown>, cb?: ZmlServiceCallback): void
  }

  export interface ZmlPageServiceManager {
    instance(url: string): ZmlServiceHandle
    stopAll(): void
  }

  export interface ZmlAppServiceBridge {
    onMessage: ((event: unknown) => void) | null
    postMessage(data: unknown): void
    offMessage(): void
  }

  export interface ZmlDisposable {
    __$dispose(): void
  }

  export interface ZmlDisposer extends ZmlDisposable {
    readonly disposed: boolean
    checkIfDisposed(): void
    registerForDispose(...resources: ZmlDisposable[]): void
    unregisterForDispose(resource: ZmlDisposable): void
  }

  export interface ZmlKPayConfig {
    id: number | string
    trialEnabled?: boolean
    testMode?: boolean
  }

  export interface ZmlKPayAppConfig extends ZmlKPayConfig {
    dialogPath: string
  }

  export interface ZmlKPay {
    isLicensed(): boolean
    /** By default resolves on acceptance. waitForCode waits for the code or a confirmed license. */
    startPurchase(options?: { waitForCode?: boolean }): Promise<void>
  }

  export type ZmlMerge = <T extends object, S extends object>(
    target: T,
    source: S,
  ) => T & S
}

declare module '@zeppos/zml/base-app' {
  import type {
    EmptyObject,
    ZmlAppForbiddenOptions,
    ZmlAppLifecycle,
    ZmlCallPayload,
    ZmlDataType,
    ZmlDeviceCallbacks,
    ZmlDeviceMessaging,
    ZmlDeviceMethods,
    ZmlHttpBody,
    ZmlHttpMethod,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlLogger,
    ZmlMessage,
    ZmlPluginFactory,
    ZmlPluginHost,
    ZmlPlugins,
    ZmlReceivedFile,
    ZmlReply,
    ZmlRequest,
    ZmlRequestOptions,
    ZmlTransferReadyState,
    ZmlTransferTask,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = {
    name?: string
    [key: string]: unknown
  }

  export interface Data<D extends DataOption> {
    _options: this
    globalData: D & {
      messaging: ZmlDeviceMessaging
    }
  }

  type ReservedKeys =
    | keyof ZmlAppLifecycle
    | keyof ZmlDeviceCallbacks
    | keyof ZmlDeviceMethods
    | 'globalData'
    | '_options'
    | 'name'

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlAppLifecycle &
    ZmlDeviceMethods &
    Data<TData> & {
      name?: string
    } & Omit<TCustom, ReservedKeys>

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    globalData?: TData
    name?: string
  } & Partial<ZmlAppLifecycle> &
    Partial<ZmlDeviceCallbacks> &
    ZmlAppForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'app'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BaseApp: Constructor
  export type {
    ZmlPluginHost,
    ZmlPluginFactory,
    ZmlMessage,
    ZmlDataType,
    ZmlHttpMethod,
    ZmlHttpBody,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlRequestOptions,
    ZmlRequest,
    ZmlCallPayload,
    ZmlReply,
    ZmlTransferTask,
    ZmlReceivedFile,
    ZmlTransferReadyState,
    ZmlDeviceMessaging,
    ZmlLogger,
  }
}

declare module '@zeppos/zml/base-page' {
  import type {
    EmptyObject,
    ZmlCallPayload,
    ZmlDataType,
    ZmlDeviceCallbacks,
    ZmlDeviceMessaging,
    ZmlDeviceMethods,
    ZmlFilePipelinePage,
    ZmlHttpBody,
    ZmlHttpMethod,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlLogger,
    ZmlMessage,
    ZmlPageForbiddenOptions,
    ZmlPageLifecycle,
    ZmlPluginFactory,
    ZmlPluginHost,
    ZmlPlugins,
    ZmlReceivedFile,
    ZmlReply,
    ZmlRequest,
    ZmlRequestOptions,
    ZmlTransferReadyState,
    ZmlTransferTask,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = {
    name?: string
    kpayDialog?: boolean
    [key: string]: unknown
  }

  export interface Data<D extends DataOption> {
    _options: this
    state: D
    readonly globalData?: Record<string, unknown>
  }

  type ReservedKeys =
    | keyof ZmlPageLifecycle
    | keyof ZmlDeviceCallbacks
    | keyof ZmlDeviceMethods
    | keyof ZmlFilePipelinePage
    | 'state'
    | 'globalData'
    | '_options'
    | 'name'
    | 'kpayDialog'

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlPageLifecycle &
    Partial<ZmlFilePipelinePage> &
    ZmlDeviceMethods &
    Data<TData> & {
      name?: string
      kpayDialog?: boolean
    } & Omit<TCustom, ReservedKeys>

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    state?: TData
    name?: string
    kpayDialog?: boolean
  } & Partial<ZmlPageLifecycle> &
    Partial<ZmlDeviceCallbacks> &
    ZmlPageForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'page'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BasePage: Constructor
  export type {
    ZmlPluginHost,
    ZmlPluginFactory,
    ZmlMessage,
    ZmlDataType,
    ZmlHttpMethod,
    ZmlHttpBody,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlRequestOptions,
    ZmlRequest,
    ZmlCallPayload,
    ZmlReply,
    ZmlTransferTask,
    ZmlReceivedFile,
    ZmlTransferReadyState,
    ZmlDeviceMessaging,
    ZmlLogger,
    ZmlFilePipelinePage,
  }
}

declare module '@zeppos/zml/base-side' {
  import type {
    EmptyObject,
    ZmlCallPayload,
    ZmlConvertLib,
    ZmlConvertOptions,
    ZmlConvertResult,
    ZmlDataType,
    ZmlDownloadOptions,
    ZmlDownloadResult,
    ZmlDownloadTask,
    ZmlHttpBody,
    ZmlHttpMethod,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlInputFileEvent,
    ZmlLogger,
    ZmlMessage,
    ZmlPluginFactory,
    ZmlPluginHost,
    ZmlPlugins,
    ZmlReceivedFile,
    ZmlReply,
    ZmlRequest,
    ZmlRequestOptions,
    ZmlSettingsChangeEvent,
    ZmlSettingsLib,
    ZmlSideCallbacks,
    ZmlSideForbiddenOptions,
    ZmlSideLifecycle,
    ZmlSideMessaging,
    ZmlSideMethods,
    ZmlTransferReadyState,
    ZmlTransferTask,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = Record<string, unknown>

  export interface Data<D extends DataOption> {
    state: D
    settings: ZmlSettingsLib
  }

  type ReservedKeys =
    | keyof ZmlSideLifecycle
    | keyof ZmlSideCallbacks
    | keyof ZmlSideMethods
    | 'state'
    | 'settings'

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlSideLifecycle &
    ZmlSideMethods &
    Data<TData> &
    Omit<TCustom, ReservedKeys>

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    state?: TData
  } & Partial<ZmlSideLifecycle> &
    Partial<ZmlSideCallbacks> &
    ZmlSideForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'side'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BaseSideService: Constructor
  export type ISettingsLib = ZmlSettingsLib
  export const settingsLib: ZmlSettingsLib
  export type IConvertLib = ZmlConvertLib
  export const convertLib: ZmlConvertLib
  export type {
    ZmlPluginHost,
    ZmlPluginFactory,
    ZmlMessage,
    ZmlDataType,
    ZmlHttpMethod,
    ZmlHttpBody,
    ZmlHttpRequestOptions,
    ZmlHttpResponse,
    ZmlRequestOptions,
    ZmlRequest,
    ZmlCallPayload,
    ZmlReply,
    ZmlTransferTask,
    ZmlReceivedFile,
    ZmlTransferReadyState,
    ZmlInputFileEvent,
    ZmlSettingsChangeEvent,
    ZmlDownloadOptions,
    ZmlDownloadResult,
    ZmlDownloadTask,
    ZmlConvertOptions,
    ZmlConvertResult,
    ZmlSettingsLib,
    ZmlConvertLib,
    ZmlSideMessaging,
    ZmlLogger,
  }
}

declare module '@zeppos/zml/3.0/module/global/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
}

declare module '@zeppos/zml/3.0/module/global/plugin/page' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
}

declare module '@zeppos/zml/metrics' {
  export interface Dimension {
    [Symbol.toPrimitive](hint: 'string'): string
    [Symbol.toPrimitive](hint: 'number' | 'default'): number
    [Symbol.toPrimitive](hint: string): string | number
  }
  export function dp(value: number): Dimension
  export function sp(value: number): Dimension
}

declare module '@zeppos/zml/base/base-app' {
  import type {
    EmptyObject,
    ZmlAppForbiddenOptions,
    ZmlAppLifecycle,
    ZmlLoggerMethods,
    ZmlMerge,
    ZmlPlugins,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = {
    name?: string
    [key: string]: unknown
  }

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlAppLifecycle &
    ZmlLoggerMethods & {
      _options: Instance<TData, TCustom>
      globalData: TData
      name?: string
    } & Omit<
      TCustom,
      | keyof ZmlAppLifecycle
      | keyof ZmlLoggerMethods
      | 'globalData'
      | '_options'
      | 'name'
    >

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    globalData?: TData
    name?: string
  } & Partial<ZmlAppLifecycle> &
    ZmlAppForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'app'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BaseApp: Constructor
  export const merge: ZmlMerge
}

declare module '@zeppos/zml/base/base-page' {
  import type {
    EmptyObject,
    ZmlLoggerMethods,
    ZmlMerge,
    ZmlPageForbiddenOptions,
    ZmlPageLifecycle,
    ZmlPlugins,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = {
    name?: string
    kpayDialog?: boolean
    [key: string]: unknown
  }

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlPageLifecycle &
    ZmlLoggerMethods & {
      _options: Instance<TData, TCustom>
      state: TData
      readonly globalData?: Record<string, unknown>
      name?: string
      kpayDialog?: boolean
    } & Omit<
      TCustom,
      | keyof ZmlPageLifecycle
      | keyof ZmlLoggerMethods
      | 'state'
      | 'globalData'
      | '_options'
      | 'name'
      | 'kpayDialog'
    >

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    state?: TData
    name?: string
    kpayDialog?: boolean
  } & Partial<ZmlPageLifecycle> &
    ZmlPageForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'page'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BasePage: Constructor
  export const merge: ZmlMerge
}

declare module '@zeppos/zml/base/base-side' {
  import type {
    EmptyObject,
    ZmlLoggerMethods,
    ZmlMerge,
    ZmlPlugins,
    ZmlSettingsChangeEvent,
    ZmlSettingsLib,
    ZmlSideForbiddenOptions,
    ZmlSideLifecycle,
  } from '@zeppos/zml/types'

  export type DataOption = Record<string, unknown>
  export type CustomOption = Record<string, unknown>

  export type Instance<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = ZmlSideLifecycle &
    ZmlLoggerMethods & {
      state: TData
      settings: ZmlSettingsLib
    } & Omit<
      TCustom,
      keyof ZmlSideLifecycle | keyof ZmlLoggerMethods | 'state' | 'settings'
    >

  export type Options<
    TData extends DataOption = EmptyObject,
    TCustom extends CustomOption = EmptyObject,
  > = TCustom & {
    state?: TData
    onSettingsChange?: (event: ZmlSettingsChangeEvent) => unknown
  } & Partial<ZmlSideLifecycle> &
    ZmlSideForbiddenOptions &
    ThisType<Instance<TData, TCustom>>

  export interface Constructor extends ZmlPlugins<'side'> {
    <
      TData extends DataOption = EmptyObject,
      TCustom extends CustomOption = EmptyObject,
    >(
      options?: Options<TData, TCustom>,
    ): Instance<TData, TCustom>
  }

  export const BaseSideService: Constructor
  export const merge: ZmlMerge
}

declare module '@zeppos/zml/3.0/module/qs/index' {
  export type Value = string | Value[] | { [key: string]: Value }
  export function parse(query: string): Record<string, Value | undefined>
  export function stringify(params: Record<string, unknown>): string
}

declare module '@zeppos/zml/3.0/module/app-service/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
}

declare module '@zeppos/zml/3.0/module/app-service/plugin/page' {
  import type {
    ZmlBuiltinPluginFactory,
    ZmlPageServiceManager,
    ZmlServiceCallback,
    ZmlServiceCallbackInfo,
    ZmlServiceHandle,
    ZmlServiceParams,
  } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export const BgService: ZmlPageServiceManager
  export type {
    ZmlServiceParams,
    ZmlServiceCallbackInfo,
    ZmlServiceCallback,
    ZmlServiceHandle,
    ZmlPageServiceManager,
  }
}

declare module '@zeppos/zml/3.0/module/app-service/plugin/app-service' {
  import type {
    ZmlAppServiceBridge,
    ZmlBuiltinPluginFactory,
  } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const appServicePlugin: ZmlBuiltinPluginFactory<'page', [file?: string]>
  export const BgService: ZmlAppServiceBridge
  export type { ZmlAppServiceBridge }
}

declare module '@zeppos/zml/3.0/module/disposable/index' {
  import type { ZmlDisposable, ZmlDisposer } from '@zeppos/zml/types'
  export const Disposable: {
    readonly dispose: '__$dispose'
    readonly DisposedError: new (message?: string) => Error
    safeDispose(resource: unknown): unknown
    safeDisposeAll(resources: Iterable<unknown>): unknown[]
    create(release: () => void): ZmlDisposable
    checkDisposed(resource: { disposed?: boolean }): void
  }
  export function IDisposable<T extends new (...args: never[]) => object>(
    ctor: T,
  ): new (...args: ConstructorParameters<T>) => InstanceType<T> & ZmlDisposer
  export function getAppDisposer(): ZmlDisposer | undefined
  export function getModuleDisposer(): ZmlDisposer | undefined
  export type { ZmlDisposable, ZmlDisposer }
}

declare module '@zeppos/zml/3.0/module/disposable/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
  export {
    Disposable,
    getAppDisposer,
    type ZmlDisposable,
    type ZmlDisposer,
  } from '@zeppos/zml/3.0/module/disposable/index'
}

declare module '@zeppos/zml/3.0/module/disposable/plugin/page' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export {
    Disposable,
    getModuleDisposer,
    type ZmlDisposable,
    type ZmlDisposer,
  } from '@zeppos/zml/3.0/module/disposable/index'
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '1.0'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/page' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '1.0'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/1.0/module/messaging/plugin/side' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '1.0'
  export const messagingPlugin: ZmlBuiltinPluginFactory<'side'>
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '2.0'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/page' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '2.0'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/2.0/module/messaging/plugin/side' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '2.0'
  export const messagingPlugin: ZmlBuiltinPluginFactory<'side'>
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/app' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const appPlugin: ZmlBuiltinPluginFactory<'app'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/page' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export function generateRandom12(): string
}

declare module '@zeppos/zml/3.0/module/messaging/plugin/side' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const API_LEVEL: '3.0'
  export const messagingPlugin: ZmlBuiltinPluginFactory<'side'>
}

declare module '@zeppos/zml/kpay/app' {
  import type {
    ZmlBuiltinPluginFactory,
    ZmlKPayAppConfig,
    ZmlKPayConfig,
  } from '@zeppos/zml/types'
  export const appPlugin: ZmlBuiltinPluginFactory<
    'app',
    [config: ZmlKPayAppConfig]
  >
  export type { ZmlKPayConfig, ZmlKPayAppConfig }
}

declare module '@zeppos/zml/kpay/page' {
  import type { ZmlBuiltinPluginFactory, ZmlKPay } from '@zeppos/zml/types'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export function getKPay(): ZmlKPay
  export type { ZmlKPay }
}

declare module '@zeppos/zml/kpay/side' {
  import type {
    ZmlBuiltinPluginFactory,
    ZmlKPayConfig,
  } from '@zeppos/zml/types'
  export const sidePlugin: ZmlBuiltinPluginFactory<
    'side',
    [config: ZmlKPayConfig]
  >
  export type { ZmlKPayConfig }
}

declare module '@zeppos/zml/file-pipeline/page' {
  import type {
    ZmlBuiltinPluginFactory,
    ZmlFilePipelinePage,
  } from '@zeppos/zml/types'
  export const pagePlugin: ZmlBuiltinPluginFactory<'page'>
  export type { ZmlFilePipelinePage }
}

declare module '@zeppos/zml/file-pipeline/side' {
  import type { ZmlBuiltinPluginFactory } from '@zeppos/zml/types'
  export const sidePlugin: ZmlBuiltinPluginFactory<'side'>
}
