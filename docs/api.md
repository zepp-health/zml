---
outline: deep
---

# API Reference

## Usage

### httpRequest API

Use http requests directly

#### Use in app.js

```javascript
import { BaseApp } from '@zeppos/zml/base-app'

App(
  BaseApp({
    globalData: {},
    onCreate() {},
    onDestroy(opts) {},
  }),
)
```

#### Use in page module

```javascript
import { BasePage } from '@zeppos/zml/base-page'
Page(
  BasePage({
    state: {},
    build() {},

    onInit() {
      this.getYourData()
    },

    getYourData() {
      return this.httpRequest({
        method: 'get',
        url: 'your url',
      })
        .then((result) => {
          console.log('result.status', result.status)
          console.log('result.statusText', result.statusText)
          console.log('result.headers', result.headers)
          console.log('result.body', result.body)
        })
        .catch((error) => {
          console.error('error=>', error)
        })
    },
    onDestroy() {
      console.log('page onDestroy invoked')
    },
  }),
)
```

#### Use in sideService module

```javascript
import { BaseSideService } from '@zeppos/zml/base-side'

AppSideService(BaseSideService())
```

See [examples/helloworld1](https://github.com/zepp-health/zml/tree/main/examples/helloworld1)

### request APIs

**The watch must establish the connection before messages can flow in both directions.** On first connection and after a disconnect, the watch can send a ready notification such as `this.call({ method: 'ready' })`. Once the phone companion receives it in `onCall`, it can send requests or notifications to the watch. The watch can also use its first application request to establish the connection. In that case, receipt in the companion’s `onRequest` confirms it is ready. Messages sent by the companion before the connection is established cannot reach the watch.

| API | Behavior |
| --- | --- |
| `this.request(data, opts?)` | Sends a request and returns a Promise for the peer’s reply. Accepts a plain object, a string, an `ArrayBuffer` or a view such as `Uint8Array`. |
| `this.call(data)` | Sends a one-way notification with the same payload types. Its `Promise<void>` resolves when the local send completes. Use `request` when you need the peer’s result. |
| `onRequest(data, reply)` | Call `reply(null, result)` on success or `reply(error)` on failure. The optional third argument sets the reply encoding, for example `reply(null, 'ready', { dataType: 'text' })`. |
| `onCall(data)` | Receives the payload of a one-way notification. |

The optional second argument to `request` accepts `timeout` (milliseconds, default 60000, starting when the request is sent after the handshake), `contentType` (request encoding) and `dataType` (requested reply encoding). ZML normally infers the encoding from the payload. Reply encodings are `json`, `text`, `bin` and `empty`. Plain objects use the ZML RPC envelope by default. Set `contentType: 'json'` to send a raw JSON object.

Existing `this.request(data)` and `this.call(data)` calls still work. Earlier versions already returned a Promise from `call` at runtime. The declaration now specifies `Promise<void>`. Handle send failures with `await` inside `try/catch` or with `.catch()`. When a page or companion service is destroyed, messages waiting for the handshake are skipped, outstanding requests reject and saved reply callbacks expire. The peer may still process a message it already received. ZML manages cancellation per instance. The public methods take no `signal` argument.

```js
// app.js
import { BaseApp } from '@zeppos/zml/base-app'

App(BaseApp())
```

```js
// page.js
import { BasePage } from '@zeppos/zml/base-page'

Page(BasePage({
  async onInit() {
    try {
      const status = await this.request({ method: 'status' }, { timeout: 5000 })
      this.log(status)
      await this.call({ method: 'statusSeen', params: { status } })
    } catch (error) {
      this.error(error)
    }
  },
}))
```

```js
// side-service.js
import { BaseSideService } from '@zeppos/zml/base-side'

AppSideService(BaseSideService({
  onRequest(req, reply) {
    if (req.method === 'status') reply(null, 'ready')
  },
  onCall(data) {
    if (data.method === 'statusSeen') this.log(data.params.status)
  },
}))
```

### Files, settings and cleanup

- `sendFile(path, params?)` returns the native transfer task. Implement `onReceivedFile(file)` for incoming transfers. If you attach listeners to a task, remove them with the task’s `off` method and the same callback reference during teardown.
- In a phone companion service, implement `onInputFile({ filePath, fileName, params })` for selected files. The last two fields are optional. Use `onSettingsChange({ key, newValue, oldValue })` for settings changes. The key can be `null`. The service releases both callbacks on teardown. For manual subscriptions using `this.settings.onChange(cb)`, call `this.settings.offChange(cb)` with the same callback.
- With the device Disposable plugins installed, use `getAppDisposer()` for the App and `getModuleDisposer()` for a page. For example, register an existing page timer with `getModuleDisposer().registerForDispose(Disposable.create(() => clearInterval(timer)))`. Import the two page helpers from `@zeppos/zml/3.0/module/disposable/plugin/page`. To release a resource early, remove it with `unregisterForDispose(resource)` and then call `Disposable.safeDispose(resource)`.

### Background services

The [background service example](https://github.com/zepp-health/zml/tree/main/examples/background-service) starts and stops a watch service, exchanges events and messages, and uses Disposable to release a page timer.

Register the `app`, `page` and `app-service` plugins from `@zeppos/zml/3.0/module/app-service/plugin/` in their respective entries. In the page, import `BgService` from the `page` entry and open the manifest path, for example `const handle = BgService.instance('app-service/main.bg-service')`.

| Call | Behavior |
| --- | --- |
| `handle.start(params, cb)`, `handle.postEvent(params, cb)` | Start the service or deliver an event. Commands for the same file run in order. Pass a parameter object to `postEvent`. Check `info.error` in the callback for denied permission, cancellation or startup failure. |
| `handle.isRunning`, `handle.stop(params, cb)` | Check status or stop the service without a permission prompt. Without a grant, the status is `false` and stopping reports an error to the callback. |
| `handle.onMessage = cb`, `handle.postMessage(data)` | Subscribe to messages from this service or send to the initialized service. In the service, import `BgService` from the `app-service` entry. Set `BgService.onMessage = cb` to receive messages and call `BgService.postMessage(data)` to reply to subscribed pages. |

### Entry points and helpers

- The full `@zeppos/zml/base-app`, `base-page` and `base-side` entries include messaging. To choose your own plugins, import the constructor from `@zeppos/zml/base/base-app`, `base/base-page` or `base/base-side` and register each plugin using `.use(factory, ...args)`. Standalone messaging plugins use `@zeppos/zml/<level>/module/messaging/plugin/<host>`. Choose `1.0`, `2.0` or `3.0` for the level and `app`, `page` or `side` for the host. Their respective exports are `appPlugin`, `pagePlugin` and `messagingPlugin`.
- Full entries provide `this.log`, `this.debug` and `this.error`. The companion service also provides `this.convert(opts)`, which returns the platform image conversion Promise.
- Import `dp` and `sp` from `@zeppos/zml/metrics`. `Number(dp(12))` uses the device scale factor and `Number(sp(12))` uses the platform font scaling function. Each falls back to 12 when its platform capability is unavailable. Their string forms are `swdpi(12)` and `12sp`, respectively.
- Import `stringify(obj)` and `parse(query)` from `@zeppos/zml/3.0/module/qs/index` for service launch parameters. The former URL-encodes the keys and values. The latter uses the device query string parser.

For plugin installation order, App Service permissions and file callback ownership, see [Plugin architecture](./plugin.md).

### File pipeline

On API_LEVEL 3.0 and above, a page can download an HTTP(S) file through its phone companion and receive its path on the watch. Use the standard `App(BaseApp())` entry and register the plugins in the companion and the page that needs the file.

```js
// app-side/index.js
import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/file-pipeline/side'

BaseSideService.use(sidePlugin)
AppSideService(BaseSideService())
```

```js
// page/home.js
import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/file-pipeline/page'

BasePage.use(pagePlugin)
Page(BasePage({
  async loadImage() {
    const path = await this.downloadFile('https://docs.zepp.com/img/logo.png', {
      convertImage: true, timeout: 60000,
    })
    return path // Pass this watch-local path to an IMG widget.
  },
}))
```

In strict TypeScript, check `if (!this.downloadFile) throw new Error('Missing file-pipeline page plugin')` before calling it. Registration updates the shared `BasePage` registry, which TypeScript cannot track across modules.

Call `loadImage()` from a button and handle its rejection. With `convertImage: true`, the companion downloads the PNG, converts it for the device, then sends the converted file over BLE. For an ordinary file, use `await this.downloadFile(url)` to transfer the original bytes. The promise resolves when the matching watch inbox file reaches `transferred`. Concurrent calls can use the same URL. The default end-to-end timeout is 60,000 ms.

HTTP errors, conversion or transfer failures, timeout, and page destruction reject the promise. The plugin releases listeners and attempts to cancel outstanding native work. A conversion already in progress finishes before the companion removes its temporary files. The caller owns each successfully received watch file and can remove it with `rmSync({ path })` from `@zos/fs` after use. The [runnable example](https://github.com/zepp-health/zml/tree/main/examples/file-pipeline) displays the downloaded image and removes the previous one on replacement.

### kpay

**kpay supports Zepp OS mini programs only. Watch faces are unsupported.**

[KiezelPay website](https://www.kiezelpay.com/) · [Official Amazfit SDK on npm (kpay-amazfit)](https://www.npmjs.com/package/kpay-amazfit)

The [purchase and restore example](https://github.com/zepp-health/zml/tree/main/examples/kpay) uses test mode by default. Set your merchant app ID in `shared/kpay-config.js` and rebuild to start a test purchase from the watch.

Paid apps can opt into the three kpay entries included in ZML without adding another npm dependency. The watch starts the purchase, the phone companion checks the license with KiezelPay, and the payment page displays the purchase code and recovery address. Register the app with KiezelPay and replace the example `12345` with its KiezelPay app ID. Share the configuration between the watch and companion.

Declare `data:os.device.info` and `device:os.local_storage` in your `app.json` permissions. The KPay plugin uses local storage for the watch’s license status and payment code. Add `page/kpay/index` to the target’s `module.page.pages` and set `module.app-side.path` to `app-side/index`.

```js
// shared/kpay-config.js
export const kpayConfig = { id: 12345, testMode: true, trialEnabled: false }
```

```js
// app.js
import { BaseApp } from '@zeppos/zml/base-app'
import { appPlugin } from '@zeppos/zml/kpay/app'
import { kpayConfig } from './shared/kpay-config'

BaseApp.use(appPlugin, { ...kpayConfig, dialogPath: 'page/kpay/index' })
App(BaseApp())
```

```js
// app-side/index.js
import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/kpay/side'
import { kpayConfig } from '../shared/kpay-config'

BaseSideService.use(sidePlugin, kpayConfig)
AppSideService(BaseSideService())
```

```js
// page/kpay/index.js
import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/kpay/page'

BasePage.use(pagePlugin)
Page(BasePage({ kpayDialog: true }))
```

```js
// page/home.js
import { getKPay } from '@zeppos/zml/kpay/page'

export async function onBuyPress() {
  const pay = getKPay()
  if (!pay.isLicensed()) await pay.startPurchase()
}
```

Call `onBuyPress()` from your buy button and handle its Promise rejection. A resolved `startPurchase()` means the companion accepted the request. After KiezelPay confirms payment, the watch updates the license and closes the payment page. Read `isLicensed()` again in the business page’s `onResume` to use the last license status saved on the watch. It returns `false` during a trial.

Use `startPurchase({ waitForCode: true })` to keep a loading indicator visible until the payment code is available or the license is confirmed. This call rejects if the companion cannot fetch the code or times out.

Set `trialEnabled` to enable the trial configured with the merchant. The example enables `testMode` for integration testing. It defaults to `false`. Switch both hosts to production before release. Test and production licenses are cached separately. When migrating an existing app, the companion reuses its KiezelPay account token and revalidates an existing purchase with the merchant service. Migrate the watch and companion to the ZML entries together.

### More complex example

See [examples/helloworld3](https://github.com/zepp-health/zml/tree/main/examples/helloworld3)
