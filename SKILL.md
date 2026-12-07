---
name: zml
description: >-
  Build, migrate, or debug Zepp OS mini programs using @zeppos/zml for watch and
  companion messaging, HTTP, file transfer, settings, App Service, kpay, or plugins.
---

# ZML for Zepp OS mini programs

## Start here

Check the app's resolved ZML version, the installed package's exports and `zml.d.ts`,
and `runtime.apiVersion` and module paths in `app.json`. Use these standard entries
for API_LEVEL 3.0+ (ZML 0.0.28 requires 3.6+). For older targets, check which
versioned plugins the installed package provides.

| Host | Import from `@zeppos/zml/` | Registration |
| --- | --- | --- |
| Watch App | `base-app` | `App(BaseApp(options))` |
| Watch page | `base-page` | `Page(BasePage(options))` |
| Phone companion | `base-side` | `AppSideService(BaseSideService(options))` |

The standard entries include messaging and file transfer. Initialize the watch App
provider before pages. Register the companion at `module.app-side.path` and the optional
settings page at `module.setting.path` in the active target.

## Messaging and HTTP

**The watch must send first on initial connection and after a disconnect.** Use the
first business `request` or a ready `call`. The companion can send back after it receives
that message in `onRequest` or `onCall`.

- `request` waits for the peer's `reply(null, result)` or `reply(error)`. Reply only to
  methods the handler owns. `call` is one-way and resolves on local send.
  [Messaging example](./examples/helloworld2).
- The watch calls `this.httpRequest({ method, url })` and the companion fetches.
  Handle rejected requests and check the response `status`.
  [HTTP example](./examples/helloworld1).

## Feature entry points

- **Download.** Register `pagePlugin` from `@zeppos/zml/file-pipeline/page` on the watch
  page with `BasePage.use(pagePlugin)` before `Page(BasePage(options))`. Register
  `sidePlugin` from `@zeppos/zml/file-pipeline/side` on the companion.
  `downloadFile(url, { convertImage: true })` converts an image for display. Omit the
  option for original bytes. Success returns the matching watch file's path after
  `transferred`. Delete files the caller owns after use.
- **Files and settings.** `sendFile` returns a native task. In `onReceivedFile`, listen
  for changes and check the current `readyState`. Use `file.filePath` after
  `transferred`. The settings page writes via `settingsStorage`. The companion's
  `onSettingsChange` and `onInputFile` also receive cold-start events after synchronous
  initialization.
  [Download, transfer and picker example](./examples/file-pipeline).
- **Watch App Service.** Declare `device:os.bg_service` and list the service path in
  `module.app-service.services`. Register the App, page and service plugins. Use
  `BgService.instance(manifestPath)`. Cold startup delivers params to `onInit` and a
  running service handles them in `onEvent`. [Example](./examples/background-service).
- **kpay.** Register the watch App, payment page and companion plugins. Share the
  merchant ID and test mode across hosts, then recheck `isLicensed()` on page resume.
  [Example](./examples/kpay).

The examples use `link:../..` to build against this repository. In a separate app,
install the intended ZML version and copy any helpers imported from `examples/shared`.

## Lifecycle and verification

`Base.use(factory, ...args)` registers the plugin on that host and returns the same
host function for chaining. Keep the usual two steps: call `BasePage.use(pagePlugin)`,
then call `Page(BasePage(options))`. Each subsequent `BasePage(options)` installs
the registered plugins on its page configuration.

When changing plugin typings, type-check an existing caller that ignores the return
from `use()` and run its registration and construction path. TypeScript cannot infer
which plugins another module has already registered.

Keep resources per instance. Remove task listeners with `off` using the original
callback, clear timers in `onDestroy` and guard late results before updating UI.
Build for the app's target and verify the paths you changed on the watch and phone,
including reconnect or cold start where applicable.

[API reference](./docs/api.md) · [Plugin architecture](./docs/plugin.md)
