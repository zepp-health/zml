# ZML — Zepp OS MiniApp development skill

ZML is a small development library for Zepp OS mini programs. It provides
HTTP requests, bidirectional watch/companion messaging, file transfer,
background services and payments. It requires **API_LEVEL 3.0 or above**.

Read `zml.d.ts` for the exact API surface of the installed version, and use
`docs/api.md`, `docs/plugin.md` and `examples/` as the source of truth. This
file is a compact guide for coding tasks.

## Hosts and entry points

A Zepp OS mini program runs on two hosts. Use the correct base for each:

- Watch app: `BaseApp` from `@zeppos/zml/base-app`
- Watch page: `BasePage` from `@zeppos/zml/base-page`
- Phone companion service: `BaseSideService` from `@zeppos/zml/base-side`

```js
// app.js
import { BaseApp } from '@zeppos/zml/base-app'
App(BaseApp({ onCreate() {} }))

// page/index.page.js
import { BasePage } from '@zeppos/zml/base-page'
Page(BasePage({ build() { layout.render(this) }, onInit() {} }))

// app-side/index.js
import { BaseSideService } from '@zeppos/zml/base-side'
AppSideService(BaseSideService({ onInit() {} }))
```

Optional capabilities are installed with `Base.use(plugin, ...args)` on the
relevant host. Register the App provider before the Page consumer when a page
plugin reads capability from App global data.

## HTTP requests

Call `this.httpRequest(data, opts?)` on a watch App or Page. The companion
service performs the fetch, so keep the Zepp app connected. The result has
`status`, `statusText`, `headers` and `body`. Check the status range yourself;
`body` may be a JSON string or an object depending on the response.

```js
this.httpRequest({ method: 'get', url: 'https://example.com/api' })
  .then((result) => {
    if (!(result.status >= 200 && result.status < 300))
      throw new Error('HTTP ' + result.status)
    const body = typeof result.body === 'string'
      ? JSON.parse(result.body)
      : result.body
  })
  .catch((error) => this.error('%s', error.message))
```

## Watch/companion messaging

**The watch must initiate the connection.** On first connection and after a
disconnect, have the watch send the first message with `this.request()` or
`this.call()`. The companion cannot reach the watch before that; messages sent
too early are dropped.

- `this.request(data, opts?)` sends a request and returns a Promise for the
  peer's reply. Use it when you need a result.
- `this.call(data)` sends a one-way notification and returns `Promise<void>`
  resolved when the local send completes.
- `onRequest(data, reply)` handles a request. Call `reply(null, result)` on
  success or `reply(error)` on failure. Reply only to methods you own.
- `onCall(data)` handles a notification.

```js
// watch page
this.request({ method: 'test.read', params: { id: 1 } })
  .then((result) => this.log('result=>%j', result))
this.call({ method: 'test.notify', params: { id: 2 } })
onRequest(req, reply) { reply(null, { ok: true }) }
onCall(req) { this.log('call=>%j', req) }
```

```js
// companion service
onRequest(req, reply) {
  if (req.method === 'test.read') reply(null, { test: 1 })
}
onCall(req) {
  if (req.method === 'test.notify') this.notifyDevice()
}
```

A page that is destroyed rejects its pending requests and invalidates saved
reply callbacks; late replies are ignored even if the page reopens.

## Files, settings and cleanup

- `this.downloadFile(url, opts?)` downloads on the companion and returns a
  watch file path. Use `{ convertImage: true }` for images the watch must
  render; raw PNG/JPG from the phone is often not displayable.
- `this.sendFile(path, params?)` sends a watch file to the companion and
  returns the native task. Keep `progress`/`change` listener references and
  remove them with `task.off(...)` during teardown.
- `onReceivedFile(file)` receives companion files. With no listener, files stay
  in the native inbox, subject to capacity. Check `file.readyState` (a queued
  file may already be terminal) and use `file.filePath` only after
  `transferred`.
- When a companion service handles `onInputFile(event)`, the phone settings UI
  can pick a file and send it to the watch. Large or unconverted images can
  fail transfer (CRC32 mismatch) or fail to render; keep preview images small.
- Companion services and settings pages share data through `settingsStorage`.
  The service listens with `settingsStorage.addListener('change', ...)`; the
  settings page writes with `setItem`. A cold start delivers the first change
  after initialization.

## Background services

Declare `device:os.bg_service` in app permissions and the service file under
`app-service.services`. Import `BgService` from the `page` entry and open the
manifest path with `BgService.instance(file)`.

- `start(params, cb)` and `postEvent(params, cb)` resolve permission before
  querying the service. A cold start delivers params to `onInit`; an active
  service receives them in `onEvent`.
- A handle's `postMessage` reaches the service; the service's
  `BgService.postMessage` reaches pages subscribed to that file. Register
  listeners before sending.
- Page destruction releases the page callbacks but lets the service run.
  Stopping cancels waiting starts for the same file.

## Payments (kpay)

Register the kpay App plugin when a merchant id is configured. On the watch
page use `getKPay()` and `startPurchase({ waitForCode: true })` to keep a
loading state until the payment code is available or the license is confirmed.
Re-read `isLicensed()` in `onResume`. Trial and production licenses are cached
separately; switch both hosts to production before release.

## Plugin architecture

`BaseApp`, `BasePage` and `BaseSideService` each own a plugin registry.
`use(factory, ...args)` accepts a factory or object mixin. Set `pluginId` for a
stable identity and `requires` for dependencies. Duplicate ids fail at
registration; missing dependencies and cycles fail before factories run.
Startup/build hooks run in install order, pause/destroy in reverse. Acquire
resources in startup and release them in `onDestroy`.

## Adapting an app to ZML

When adding ZML to an existing Zepp OS mini program:

1. Set `apiVersion` to 3.0+ in `app.json` and add the permissions you need
   (`data:os.device.info`, `device:os.bg_service`, etc.).
2. Convert the app/page/companion entries to `BaseApp`, `BasePage` and
   `BaseSideService`. Keep a single App instance; pages read capabilities from
   App global data.
3. Replace direct fetch with `httpRequest` on the watch and direct messaging
   with `request`/`call` plus `onRequest`/`onCall`.
4. Make the watch send the first message on connect; never rely on the
   companion initiating a cold connection.
5. Register optional plugins with `.use()` on the host that needs them.
6. Add `onDestroy` cleanup for listeners, timers and file tasks.
7. Put UI strings in `page/i18n/{en-US,zh-CN}.po` and read them with
   `getText(key)` from `@zos/i18n`. Keep app display names in `app.json` i18n.

## Examples

Study these under `examples/`:

- `helloworld1` — HTTP request and response display
- `helloworld2` — BLE request/notify and companion settings
- `helloworld3` — connectivity demo: messaging, HTTP proxy, file transfer
- `file-pipeline` — download/convert and phone file picking
- `background-service` — service lifecycle, events and messages
- `syncData` — sensor upload with a shared upload helper
- `kpay` — payment flow
