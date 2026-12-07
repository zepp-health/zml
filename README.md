# ZML

English | [简体中文](./README_CN.md)

A mini development library for Zepp OS mini programs. Currently integrates network requests, communication and other functions.

## API_LEVEL Required

The standard `base-app`, `base-page` and `base-side` entries target API_LEVEL 3.0+. ZML 0.0.28 requires 3.6+. For older targets, check which versioned plugins the installed package provides.

**The watch must initiate the connection.** On first connection and after a disconnect, the watch sends a message to the phone companion service using `this.request()` or `this.call()`. Messages sent by the companion before the connection is established cannot reach the watch.

## Usage

### Skill prompt for your agent

Run `npx @zeppos/zml --skill` to print the full guide for AI agents. It covers
the host entry points, HTTP, messaging, files, background services, payments,
plugin architecture and how to adapt an existing app to ZML. The same guide is
in [SKILL.md](./SKILL.md).

```sh
npx @zeppos/zml --skill
```

To use it with your agent, paste the output into the conversation, or point the
agent at `SKILL.md` in this repository. When adding ZML to an app, have the
agent check `zml.d.ts` for the installed API surface and consult `docs/api.md`
and `examples/` for details.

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

See [examples/helloworld1](./examples/helloworld1)

### request APIs

`this.request(data, opts?)` returns the peer’s reply and accepts timeout and encoding options. `this.call(data)` sends a one-way notification and returns `Promise<void>`. If a page is destroyed, sends waiting for the handshake are skipped and pending requests reject. The example handles errors for both operations.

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

See the [API reference](./docs/api.md) for options, callbacks and cleanup, and the [plugin guide](./docs/plugin.md) for dependencies, lifecycle and App Service permissions.

The built-in kpay payment plugin supports Zepp OS mini programs only. Watch faces are unsupported. See the [kpay setup guide](./docs/api.md#kpay) and the [purchase and restore example](./examples/kpay).

[KiezelPay website](https://www.kiezelpay.com/) · [Official Amazfit SDK on npm (kpay-amazfit)](https://www.npmjs.com/package/kpay-amazfit)

To download a file on the watch, use the opt-in [file pipeline](./docs/api.md#file-pipeline). The [image example](./examples/file-pipeline) downloads a PNG on the phone, converts it and displays it on the watch.

### More complex example

See [examples/helloworld3](./examples/helloworld3)


## License

Licensed under the [Apache License, Version 2.0](LICENSE.txt) license.

Copyright (c) 2023-present Zepp Health. All Rights Reserved.
