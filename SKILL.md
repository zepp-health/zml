---
name: zml
description: >-
  Use when building, migrating, or debugging Zepp OS mini programs with
  @zeppos/zml (messaging, HTTP, file transfer, file-pipeline, settings,
  App Service, kpay, or ZML plugins).
---

# ZML (`@zeppos/zml`)

## Setup & Hosts

Check installed `@zeppos/zml` version, `zml.d.ts`, and `app.json` (`runtime.apiVersion`, `module.app-side.path`, optional `module.setting.path`).
Standard entries require **API_LEVEL 3.0+** (0.0.28 requires **3.6+**). For 1.0/2.0, combine `@zeppos/zml/base/base-{app,page,side}` with `@zeppos/zml/<level>/module/messaging/plugin/<app|page|side>`.

| Host | Import (`@zeppos/zml/...`) | Register | Host-only hooks & built-ins |
| --- | --- | --- | --- |
| Watch App | `base-app` | `App(BaseApp(opts))` | `globalData`, `onCreate`, `httpRequest` |
| Watch Page | `base-page` | `Page(BasePage(opts))` | `state`, `onInit`/`build`/`onResume`/`onPause`, `httpRequest` |
| Companion | `base-side` | `AppSideService(BaseSideService(opts))` | `state`, `settings`, `onInit`/`onRun`, `onSettingsChange`, `onInputFile`, `fetch`, `download`, `convert` |

All standard hosts include messaging (`request`, `call`, `onRequest`, `onCall`), file transfer (`sendFile`, `onReceivedFile`), `log`/`debug`/`error`, and `onDestroy`. Initialize `BaseApp` before pages.

## Hard Invariants

- **Watch initiates:** On initial connect and after every disconnect, the watch MUST send the first `request` or `call`; earlier companion sends cannot reach the watch.
- **Reply only to owned methods:** `request(data, opts?)` awaits `reply(null, data)` or `reply(error)`. Ignore unknown methods in `onRequest` so built-in plugins (`httpRequest`, `file-pipeline`, `kpay`) handle theirs. `call(data)` is one-way (`Promise<void>`).
- **Plugin order & host isolation:** Call `Base*.use(plugin, ...args)` **before** `App/Page/AppSideService(Base*(opts))`. Never cross-register plugins across hosts or use another host's hooks/props.
- **Cleanup & async safety:** Keep state per instance; detach listeners (`off`, `offChange`) with the exact original callback; clear timers / dispose in `onDestroy`; guard late async results before touching UI.

## Core Patterns & Opt-in Plugins

- **HTTP:** Watch calls `this.httpRequest({ method, url, headers?, body?, timeout? })` (proxied via companion `fetch`); handle rejections and check `res.status`.
- **File pipeline:** Register `pagePlugin` (`@zeppos/zml/file-pipeline/page`) + `sidePlugin` (`@zeppos/zml/file-pipeline/side`). Call `this.downloadFile(url, { convertImage?, timeout? })` (guard optional method in strict TS); resolves to watch path after `transferred`; caller deletes owned files (`rmSync`).
- **Files & settings:** `sendFile(path, opts?)` returns a native task. In `onReceivedFile(file)`, listen for changes **and** check current `readyState`; read `file.filePath` after `transferred`. Companion `onSettingsChange` (`key` may be `null`) and `onInputFile` also fire on cold start after sync init.
- **App Service (watch):** Add `device:os.bg_service` and `module.app-service.services` in `app.json`; register `@zeppos/zml/3.0/module/app-service/plugin/{app,page,app-service}`; use `BgService.instance(manifestPath)` (cold start -> `onInit`, running -> `onEvent`).
- **kpay (mini programs only, no watch faces):** Declare `data:os.device.info` and `device:os.local_storage` in `permissions`. Add `page/kpay/index` in `module.page.pages`. Register `@zeppos/zml/kpay/{app,page,side}` with shared `{ id, testMode?, trialEnabled? }` (`app` adds `dialogPath`; dialog page passes `{ kpayDialog: true }`). Recheck `getKPay().isLicensed()` in `onResume`.
- **Helpers:** `@zeppos/zml/metrics` (`dp`/`sp`), `@zeppos/zml/3.0/module/disposable/plugin/{app,page}` (`Disposable`, `getAppDisposer`, `getModuleDisposer`), `@zeppos/zml/3.0/module/qs/index` (`parse`/`stringify`).

## Verification

- Run `tsc --noEmit` — strict `zml.d.ts` catches host mismatches, wrong hooks, and invalid options/callbacks.
- Check `node_modules/@zeppos/zml/zml.d.ts` and `docs/api.md` only when exact signatures/options are needed.
- Build for target and test watch + phone, including disconnect/reconnect and cold-start paths.
