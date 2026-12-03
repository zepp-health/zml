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

Device apps, pages and phone companion services can use these methods in either direction.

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

### More complex example

See [examples/helloworld3](https://github.com/zepp-health/zml/tree/main/examples/helloworld3)