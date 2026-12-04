# ZML

[English](./README.md) | 简体中文

一个为 Zepp OS 小程序的开发迷你开发库。目前集成了网络请求,通信等功能。

## API_LEVEL 要求

这个库要求 **API_LEVEL 3.0** 以上

### 请注意

ZML`0.0.28` 要求 **API_LEVEL 3.6** 以上。

**通信连接必须由手表发起。** 首次连接或断线重连时，手表先用 `this.request()` 或 `this.call()` 向手机伴生服务发送消息。连接建立前，伴生服务发出的消息无法送达手表。

## 使用

### 给 Agent 的技能指令

复制下面的指令，把方括号里的内容换成你的需求。

```text
用 @zeppos/zml 为 Zepp OS 小程序实现[功能]。按项目使用的 ZML 版本核对 zml.d.ts，并参考 GitHub 仓库 zepp-health/zml 的 docs/zh/api.md 和 examples/。
手表端使用 BaseApp 和 BasePage，手机伴生端使用 BaseSideService。HTTP 请求用 this.httpRequest，双端请求应答用 this.request，单向通知用 this.call。需要额外能力时，在对应端用 .use() 注册插件。
首次连接和断线重连都由手表先发消息，伴生服务收到后再向手表发送请求或通知。
```

### httpRequest API

直接使用 http 请求

#### app.js 中使用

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

#### page 模块中使用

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

#### sideService 模块中使用

```javascript
import { BaseSideService } from '@zeppos/zml/base-side'

AppSideService(BaseSideService())
```

查看 [examples/helloworld1](./examples/helloworld1)

### request APIs

`this.request(data, opts?)` 返回对端的回复，可设置超时和编码。`this.call(data)` 发送单向通知，返回 `Promise<void>`。页面销毁时，等待握手的消息会跳过发送，未完成的请求会被拒绝。示例在调用处处理这两种发送的错误。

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

完整参数、回调和资源释放示例见 [API 参考](./docs/zh/api.md)。插件依赖、生命周期和 App Service 权限见[插件指南](./docs/zh/plugin.md)。

内置的 kpay 支付插件仅支持 Zepp OS 小程序，不支持表盘。参见 [kpay 使用说明](./docs/zh/api.md#kpay)和[购买与恢复示例](./examples/kpay)。

[KiezelPay 官网](https://www.kiezelpay.com/) · [官方 Amazfit SDK（npm 包 kpay-amazfit）](https://www.npmjs.com/package/kpay-amazfit)

手表页面可以按需接入[文件下载、转换与传输插件](./docs/zh/api.md#文件下载、转换与传输)。[图片下载示例](./examples/file-pipeline)演示从手机下载 PNG、转换并发送到手表显示。

### 更复杂的例子

查看 [examples/helloworld3](./examples/helloworld3)

## 许可协议

本项目遵循 Apache License Version 2.0 协议，详情见 [LICENSE 声明](LICENSE.txt)。

Copyright (c) 2023-present Zepp Health. All Rights Reserved.
