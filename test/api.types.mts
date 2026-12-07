// Type-check with: tsc --strict --noEmit --target es2022 --module nodenext --moduleResolution nodenext test/api.types.mts
import {
  BaseApp,
  type ZmlHttpResponse,
  type ZmlReply,
  type ZmlRequest,
} from '@zeppos/zml/base-app'
import { BasePage } from '@zeppos/zml/base-page'
import { BaseSideService } from '@zeppos/zml/base-side'
import { BaseApp as BareApp } from '@zeppos/zml/base/base-app'
import { BasePage as BarePage } from '@zeppos/zml/base/base-page'
import { BaseSideService as BareSide } from '@zeppos/zml/base/base-side'
import { dp, sp } from '@zeppos/zml/metrics'
import { parse, stringify } from '@zeppos/zml/3.0/module/qs/index'
import { appPlugin as globalApp } from '@zeppos/zml/3.0/module/global/plugin/app'
import { pagePlugin as globalPage } from '@zeppos/zml/3.0/module/global/plugin/page'
import { appPlugin as appServiceApp } from '@zeppos/zml/3.0/module/app-service/plugin/app'
import {
  BgService as PageBgService,
  pagePlugin as appServicePage,
} from '@zeppos/zml/3.0/module/app-service/plugin/page'
import {
  BgService as ServiceBgService,
  appServicePlugin,
} from '@zeppos/zml/3.0/module/app-service/plugin/app-service'
import {
  Disposable,
  IDisposable,
  getAppDisposer,
  getModuleDisposer,
} from '@zeppos/zml/3.0/module/disposable/index'
import { appPlugin as disposableApp } from '@zeppos/zml/3.0/module/disposable/plugin/app'
import { pagePlugin as disposablePage } from '@zeppos/zml/3.0/module/disposable/plugin/page'
import { appPlugin as msgApp3 } from '@zeppos/zml/3.0/module/messaging/plugin/app'
import { pagePlugin as msgPage3 } from '@zeppos/zml/3.0/module/messaging/plugin/page'
import { messagingPlugin as msgSide3 } from '@zeppos/zml/3.0/module/messaging/plugin/side'
import { appPlugin as kpayApp } from '@zeppos/zml/kpay/app'
import { pagePlugin as kpayPage, getKPay } from '@zeppos/zml/kpay/page'
import { sidePlugin as kpaySide } from '@zeppos/zml/kpay/side'
import { pagePlugin as filePipePage } from '@zeppos/zml/file-pipeline/page'
import { sidePlugin as filePipeSide } from '@zeppos/zml/file-pipeline/side'

// ---------------------------------------------------------------------------
// 1. Host-plugin branding & plugin argument checking
// ---------------------------------------------------------------------------
BaseApp.use(globalApp)
  .use(appServiceApp)
  .use(disposableApp)
  .use(msgApp3)
  .use(kpayApp, { id: 123, dialogPath: 'page/kpay/index' })

BasePage.use(globalPage)
  .use(appServicePage)
  .use(appServicePlugin)
  .use(appServicePlugin, 'app-service/main.bg-service')
  .use(disposablePage)
  .use(msgPage3)
  .use(kpayPage)
  .use(filePipePage)

BaseSideService.use(msgSide3)
  .use(kpaySide, { id: 'abc', testMode: true })
  .use(filePipeSide)

// Custom unbranded plugin factory and object mixin (even with a `call` method)
function customPlugin(_instance: Record<string, unknown>, unit: string) {
  return { format: (v: number) => `${v}${unit}` }
}
customPlugin.pluginId = 'custom.unit'
BasePage.use(customPlugin, 'km').use({
  helper() {
    return 1
  },
  call() {},
})

// Cross-host built-in plugin registrations must fail:
// @ts-expect-error page plugin cannot be registered on BaseApp
BaseApp.use(filePipePage)
// @ts-expect-error page plugin cannot be registered on BaseApp
BaseApp.use(kpayPage)
// @ts-expect-error side plugin cannot be registered on BaseApp
BaseApp.use(kpaySide, { id: 1 })
// @ts-expect-error app-service plugin registers on BasePage, not BaseApp
BaseApp.use(appServicePlugin)
// @ts-expect-error app plugin cannot be registered on BasePage
BasePage.use(kpayApp, { id: 1, dialogPath: 'page/kpay' })
// @ts-expect-error side plugin cannot be registered on BasePage
BasePage.use(filePipeSide)
// @ts-expect-error app messaging plugin cannot be registered on BasePage
BasePage.use(msgApp3)
// @ts-expect-error page plugin cannot be registered on BaseSideService
BaseSideService.use(filePipePage)
// @ts-expect-error app plugin cannot be registered on BaseSideService
BaseSideService.use(kpayApp, { id: 1, dialogPath: 'page/kpay' })
// @ts-expect-error app global plugin cannot be registered on BaseSideService
BaseSideService.use(globalApp)

// Missing or invalid plugin arguments must NOT fall through to mixin overload:
// @ts-expect-error kpay appPlugin requires config
BaseApp.use(kpayApp)
// @ts-expect-error kpay appPlugin requires dialogPath
BaseApp.use(kpayApp, { id: 1 })
// @ts-expect-error kpay sidePlugin requires config
BaseSideService.use(kpaySide)
// @ts-expect-error appServicePlugin file arg must be a string
BasePage.use(appServicePlugin, 123)

// ---------------------------------------------------------------------------
// 2. Wrong-host options, hooks, callbacks, and methods
// ---------------------------------------------------------------------------
BaseApp({
  // @ts-expect-error BaseApp uses globalData, not state
  state: { count: 0 },
})
BaseApp({
  // @ts-expect-error BaseApp does not have onInit
  onInit() {},
})
BaseApp({
  // @ts-expect-error BaseApp does not have build
  build() {},
})
BaseApp({
  // @ts-expect-error BaseApp does not have onSettingsChange
  onSettingsChange() {},
})
BaseApp({
  // @ts-expect-error BaseApp does not have onInputFile
  onInputFile() {},
})
BaseApp({
  // @ts-expect-error BaseApp does not have kpayDialog
  kpayDialog: true,
})

BasePage({
  // @ts-expect-error BasePage does not accept globalData in options
  globalData: { token: 'x' },
})
BasePage({
  // @ts-expect-error BasePage does not have onCreate
  onCreate() {},
})
BasePage({
  // @ts-expect-error BasePage does not have onRun
  onRun() {},
})
BasePage({
  // @ts-expect-error BasePage does not have onSettingsChange
  onSettingsChange() {},
})
BasePage({
  // @ts-expect-error BasePage does not have onInputFile
  onInputFile() {},
})
BasePage({
  // @ts-expect-error kpayDialog must be boolean
  kpayDialog: 'yes',
})

BaseSideService({
  // @ts-expect-error BaseSideService does not accept globalData
  globalData: {},
})
BaseSideService({
  // @ts-expect-error BaseSideService does not have onCreate
  onCreate() {},
})
BaseSideService({
  // @ts-expect-error BaseSideService does not have build
  build() {},
})
BaseSideService({
  // @ts-expect-error BaseSideService does not have onBleChanged
  onBleChanged() {},
})
BaseSideService({
  // @ts-expect-error BaseSideService does not accept settings in options
  settings: {},
})

// ---------------------------------------------------------------------------
// 3. State / globalData / custom method inference & omitted-data typo checks
// ---------------------------------------------------------------------------
BaseApp({
  globalData: { token: 'abc' },
  onCreate() {
    const token: string = this.globalData.token
    this.globalData.messaging.connect()
    this.messaging.connect()
    this.logger.info(token)
    // @ts-expect-error unknown globalData field
    void this.globalData.typo
    // @ts-expect-error fetch is side-only
    void this.fetch
    // @ts-expect-error download is side-only
    void this.download
  },
  onBleChanged(connected) {
    const flag: boolean = connected
    void flag
  },
})

BaseApp({
  onCreate() {
    this.globalData.messaging.connect()
    // @ts-expect-error omitted globalData does not allow arbitrary keys
    void this.globalData.typo
  },
})

BasePage({
  state: { count: 0 },
  inc(): number {
    this.state.count += 1
    return this.state.count
  },
  onInit(params) {
    // @ts-expect-error onInit params may be undefined
    void params.length
    void params?.length
    void this.globalData
    this.messaging.cancelAllRequest()

    // httpRequest's generic types the response body, supports body string/object & opts.
    this.httpRequest<{ text: string }>(
      {
        method: 'POST',
        url: 'https://example.com',
        baseURL: 'https://api.example.com',
        body: JSON.stringify({ hello: 'world' }),
      },
      { timeout: 5000 },
    ).then((result) => {
      const text: string = result.body.text
      const typedRes: ZmlHttpResponse<{ text: string }> = result
      void [text, typedRes]
      // @ts-expect-error unknown body field
      void result.body.missing
    })

    // Without a generic the body stays unknown.
    this.httpRequest({ method: 'get', url: 'https://example.com' }).then(
      (result) => void result.body,
    )

    // Invalid HTTP method is caught.
    this.httpRequest({
      // @ts-expect-error invalid HTTP method
      method: 'GETT',
      url: 'https://example.com',
    })
  },
  build() {
    const next: number = this.inc()
    void next
    // @ts-expect-error unknown state field
    void this.state.typo
    // @ts-expect-error fetch is side-only
    void this.fetch
  },
  onBleChanged(connected) {
    const ok: boolean = connected
    void ok
  },
})

BasePage({
  build() {
    // @ts-expect-error omitted state does not allow arbitrary keys
    void this.state.typo
  },
})

// ---------------------------------------------------------------------------
// 4. Request overloads, onRequest/onCall/reply, files, side APIs & settings
// ---------------------------------------------------------------------------
BasePage({
  async onInit() {
    const textReply: string = await this.request(
      { method: 'ping' },
      { dataType: 'text' },
    )
    const binReply: Uint8Array = await this.request(
      { method: 'bytes' },
      { dataType: 'bin' },
    )
    const emptyReply: Uint8Array = await this.request(
      { method: 'ack' },
      { dataType: 'empty' },
    )
    const jsonReply: { ok: boolean } = await this.request<{ ok: boolean }>({
      method: 'status',
    })
    void [textReply, binReply, emptyReply, jsonReply]

    // @ts-expect-error invalid dataType
    void this.request({ method: 'x' }, { dataType: 'xml' })
    // @ts-expect-error public request takes no 3rd signal argument
    void this.request({ method: 'x' }, {}, {})

    const task = this.sendFile('data://photo.png', { id: 1 })
    const onChange = (e: { data?: { readyState?: string } }) => void e
    task.on('change', onChange)
    task.off('change', onChange)
    // @ts-expect-error invalid file transfer event name
    task.on('invalid', () => {})
  },
  onReceivedFile(file) {
    void file.readyState
    void file.filePath
  },
})

BaseSideService({
  state: { ready: false },
  async onInit() {
    this.state.ready = true
    // @ts-expect-error unknown state field
    void this.state.typo
    // @ts-expect-error httpRequest is device-only
    void this.httpRequest
    // @ts-expect-error connect is device-only
    void this.messaging.connect
    this.messaging.start()

    // fetch returns ZmlHttpResponse<T>, not raw T
    const res = await this.fetch<{ ok: boolean }>({
      url: 'https://example.com',
      method: 'POST',
      body: { count: 1 },
    })
    const status: number = res.status
    const ok: boolean = res.body.ok
    void [status, ok]

    // settings.getItem returns T | null
    const token = this.settings.getItem('token')
    // @ts-expect-error settings.getItem may return null
    void token.toUpperCase()
    void token?.toUpperCase()
    const count = this.settings.getItem<number>('count')
    // @ts-expect-error settings.getItem<number> may return null
    void (count + 1)

    // download accepts timeout/headers/filePath and returns ZmlDownloadTask
    const dl = this.download('https://example.com/a.png', {
      timeout: 6000,
      headers: { Accept: 'image/png' },
      filePath: 'a.png',
    })
    dl.onSuccess = (e) => void e.filePath
    dl.cancel()
    // @ts-expect-error timeout must be a number
    this.download('https://example.com/a.png', { timeout: '6000' })

    // convert requires filePath
    const converted = await this.convert({
      filePath: 'data://download/a.png',
      targetFilePath: 'data://download/b.png',
    })
    void converted.targetFilePath
    // @ts-expect-error convert requires filePath
    void this.convert({})
  },
  onRequest(req: ZmlRequest, reply: ZmlReply) {
    // @ts-expect-error params is optional and may be undefined
    void req.params['id']
    void req.params?.['id']
    if (req.method === 'ping') {
      reply(null, 'pong', { dataType: 'text' })
      return
    }
    if (req.method === 'empty') {
      reply(null)
      return
    }
    reply(new Error('unknown'))
    reply({ message: 'unknown' })
    // @ts-expect-error cannot pass both error and data
    reply(new Error('bad'), { ok: true })
    // @ts-expect-error invalid dataType in reply
    reply(null, 'x', { dataType: 'xml' })
    // @ts-expect-error reply requires at least an error/null argument
    reply()
  },
  onCall(data) {
    // @ts-expect-error params is optional and may be undefined
    void data.params['value']
    void data.params?.['value']
  },
  onInputFile(event) {
    const path: string = event.filePath
    void path
  },
  onSettingsChange({ key, newValue, oldValue }) {
    void [key, newValue, oldValue]
  },
})

BaseSideService({
  onInit() {
    // @ts-expect-error omitted state does not allow arbitrary keys
    void this.state.typo
  },
})

// ---------------------------------------------------------------------------
// 5. Bare hosts, BgService split, Disposable, qs, kpay, metrics, & no globals
// ---------------------------------------------------------------------------
BareApp.use(globalApp)
// @ts-expect-error cross-host plugin rejected on bare BaseApp too
BareApp.use(filePipePage)
BareApp({
  onCreate() {
    this.log('bare app')
  },
})

BarePage.use(globalPage)
BarePage({
  onInit() {
    this.log('bare page')
  },
})

BareSide.use(msgSide3)
BareSide({
  onInit() {
    this.log('bare side')
    void this.settings.getItem('k')
  },
})

// BgService page vs service split + reserved param keys
const bgHandle = PageBgService.instance('app-service/main.bg-service')
bgHandle.start({ topic: 'sync' })
bgHandle.postEvent({ action: 'run' })
// @ts-expect-error _u is reserved by ZML
bgHandle.start({ _u: 'reserved' })
// @ts-expect-error _s is reserved by ZML
bgHandle.postEvent({ _s: 'reserved' })
// @ts-expect-error page BgService uses handle.postMessage, not BgService.postMessage
PageBgService.postMessage('hi')

ServiceBgService.onMessage = (msg) => void msg
ServiceBgService.postMessage({ ok: true })
ServiceBgService.offMessage()
// @ts-expect-error service BgService does not expose instance()
ServiceBgService.instance('app-service/main.bg-service')

// Disposable
class Resource {}
const DisposableResource = IDisposable(Resource)
const resObj = new DisposableResource()
Disposable.checkDisposed(resObj)
Disposable.checkDisposed({})
void [getAppDisposer(), getModuleDisposer()]

// qs
const parsed = parse('a=1')
const aVal = parsed['a']
// @ts-expect-error parsed query keys may be undefined
const mustExist: string = aVal
void [mustExist, stringify({ a: 1 })]

// kpay
const kpay = getKPay()
void kpay.isLicensed()
void kpay.startPurchase({ waitForCode: true })

// dp/sp produce dimension objects that coerce to a number at runtime.
const asNumber: number = Number(dp(12))
const asString: string = String(sp(20))
void [asNumber, asString]

// Zero global namespace pollution from zml.d.ts:
// @ts-expect-error Optional must not leak into global scope
type _LeakOptional = Optional<() => void>
// @ts-expect-error InstanceMethod must not leak into global scope
type _LeakInstanceMethod = InstanceMethod
// @ts-expect-error CallBackInterface must not leak into global scope
type _LeakCallBack = CallBackInterface
// @ts-expect-error ZmlPluginFactory must not leak into global scope
type _LeakPluginFactory = ZmlPluginFactory<[]>
void (null as unknown as [_LeakOptional, _LeakInstanceMethod, _LeakCallBack, _LeakPluginFactory])
