---
outline: deep
---

# API 参考

## 使用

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

查看 [examples/helloworld1](https://github.com/zepp-health/zml/tree/main/examples/helloworld1)

### request APIs

**先由手表建立连接，再进行双向通信。** 首次连接或断线重连时，可以让手表发送就绪通知，例如 `this.call({ method: 'ready' })`。手机伴生服务在 `onCall` 中收到该通知后，即可向手表发送请求或通知。手表也可以用首个业务请求建立连接，伴生服务在 `onRequest` 中收到请求即可。连接建立前，伴生服务发出的消息无法送达手表。

| 接口 | 用法 |
| --- | --- |
| `this.request(data, opts?)` | 发送请求，返回 Promise，成功时得到对端的回复。支持普通对象、字符串、`ArrayBuffer` 和 `Uint8Array` 等缓冲区视图。 |
| `this.call(data)` | 发送相同类型的单向通知，返回 `Promise<void>`。成功表示本地发送完成。需要知道对端处理结果时用 `request`。 |
| `onRequest(data, reply)` | 收到请求后用 `reply(null, result)` 回复，或用 `reply(error)` 返回错误。可用第三个参数指定回复编码，例如 `reply(null, 'ready', { dataType: 'text' })`。 |
| `onCall(data)` | 接收单向通知，参数是发送方传入的消息内容。 |

`request` 的第二个参数支持 `timeout`（毫秒，默认 60000，从握手完成、开始发送请求时计时）、`contentType`（请求编码）和 `dataType`（期望的回复编码）。通常由 ZML 根据数据推断编码。回复可指定 `json`、`text`、`bin` 或 `empty`。普通对象默认使用 ZML 的 RPC 封装；显式设置 `contentType: 'json'` 可以发送原始 JSON 对象。

原有的 `this.request(data)` 和 `this.call(data)` 写法仍然有效。`call` 原先在运行时也返回 Promise，现在类型声明为 `Promise<void>`。请用 `await` 配合 `try/catch`，或用 `.catch()` 处理发送失败。页面退出或伴生服务销毁后，等待握手的消息会跳过发送，尚未完成的请求会被拒绝，保留的回复函数会失效。对端已经收到的消息仍可能执行。取消由 ZML 按实例管理，调用方无需传入 `signal`。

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

### 文件、设置与资源释放

- `sendFile(path, params?)` 返回原生传输任务。用 `onReceivedFile(file)` 接收传入文件。若自己给任务注册了监听，在销毁时用同一回调引用调用任务的 `off`。
- 手机伴生服务用 `onInputFile({ filePath, fileName, params })` 接收用户选中的文件，后两个字段可省略。用 `onSettingsChange({ key, newValue, oldValue })` 接收设置变化，`key` 可能为 `null`。这两个生命周期回调随服务自动释放。手动调用 `this.settings.onChange(cb)` 注册的监听，用 `this.settings.offChange(cb)` 单独解除。
- 已安装设备端 Disposable 插件时，App 使用 `getAppDisposer()`，页面使用 `getModuleDisposer()`。例如在页面初始化时用 `getModuleDisposer().registerForDispose(Disposable.create(() => clearInterval(timer)))` 登记已有定时器。这两个页面辅助接口可从 `@zeppos/zml/3.0/module/disposable/plugin/page` 导入。`unregisterForDispose(resource)` 只解除登记，提前释放时还需调用 `Disposable.safeDispose(resource)`。

### 后台服务

[ZML 后台服务测试](https://github.com/zepp-health/zml/tree/main/examples/background-service)演示启动、事件、双向消息和停止，并用 Disposable 释放页面计时器。

App、页面和后台服务分别注册 `@zeppos/zml/3.0/module/app-service/plugin/` 下的 `app`、`page` 和 `app-service` 插件。在页面从 `page` 入口导入 `BgService`，用清单中的路径取得句柄，例如 `const handle = BgService.instance('app-service/main.bg-service')`。

| 调用 | 行为 |
| --- | --- |
| `handle.start(params, cb)`、`handle.postEvent(params, cb)` | 按文件顺序启动或投递事件。`postEvent` 需要参数对象。在回调中检查 `info.error` 以处理拒绝授权、取消或启动失败。 |
| `handle.isRunning`、`handle.stop(params, cb)` | 查询或停止服务时不会弹出授权框。没有权限时状态为 `false`，停止操作通过回调返回错误。 |
| `handle.onMessage = cb`、`handle.postMessage(data)` | 页面订阅该服务的消息，或向已就绪的服务发消息。服务从自己的 `app-service` 入口导入 `BgService`，通过 `BgService.onMessage = cb` 接收，通过 `BgService.postMessage(data)` 回复订阅页面。 |

### 入口与辅助方法

- 完整入口 `@zeppos/zml/base-app`、`base-page`、`base-side` 已安装消息插件。自行组合时，从 `@zeppos/zml/base/base-app`、`base/base-page` 或 `base/base-side` 取对应构造器，再用 `.use(factory, ...args)` 注册插件。独立消息插件路径为 `@zeppos/zml/<level>/module/messaging/plugin/<host>`，`level` 可选 `1.0`、`2.0`、`3.0`，`host` 为 `app`、`page` 或 `side`。对应导出名依次是 `appPlugin`、`pagePlugin`、`messagingPlugin`。
- 完整入口的实例可调用 `this.log`、`this.debug`、`this.error`。伴生端还可调用 `this.convert(opts)`，返回平台图片转换的 Promise。
- 从 `@zeppos/zml/metrics` 导入 `dp` 和 `sp`。`Number(dp(12))` 使用设备缩放因子，`Number(sp(12))` 使用平台字号换算。相应平台能力缺失时数值为 12。字符串形式分别是 `swdpi(12)` 和 `12sp`。
- 从 `@zeppos/zml/3.0/module/qs/index` 导入 `stringify(obj)` 和 `parse(query)`，用于服务启动参数。前者对键和值做 URL 编码，后者使用设备的查询串解析器。

插件安装顺序、App Service 权限和文件回调归属见[插件系统架构](./plugin.md)。

### 文件下载、转换与传输

API_LEVEL 3.0 及以上的小程序可以从手表页面发起 HTTP(S) 下载，由手机伴生服务处理文件，再取得手表上的本地路径。App 使用标准的 `App(BaseApp())`，伴生服务和需要下载的页面分别注册插件。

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
    return path // 可直接传给手表 IMG 控件的 src。
  },
}))
```

严格模式 TypeScript 将 `this.downloadFile` 视为可选方法。调用前可以用 `if (!this.downloadFile) throw new Error('Missing file-pipeline page plugin')` 检查。插件注册更新的是共享的 `BasePage` 注册表，TypeScript 无法跨模块追踪其状态。

在按钮回调中调用 `loadImage()` 并处理异常。`convertImage: true` 适用于 PNG，手机先下载原图，转换成手表支持的格式，再通过蓝牙发送。普通文件直接调用 `await this.downloadFile(url)`，按原始内容传输。匹配的收件箱文件进入 `transferred` 状态后，Promise 返回手表本地路径。同一个 URL 可以并发下载。整个流程默认超时 60,000 毫秒。

HTTP 错误、转换或传输失败、超时和页面销毁都会拒绝 Promise。插件释放监听器，并尝试取消仍在执行的原生任务。已开始的图片转换会在结束后清理手机端临时文件。成功接收的手表文件由调用方管理，用完可调用 `@zos/fs` 的 `rmSync({ path })` 删除。[完整示例](https://github.com/zepp-health/zml/tree/main/examples/file-pipeline)演示了显示图片、替换旧图片及退出时的清理。

### kpay

**kpay 仅支持 Zepp OS 小程序，不支持表盘。**

[KiezelPay 官网](https://www.kiezelpay.com/) · [官方 Amazfit SDK（npm 包 kpay-amazfit）](https://www.npmjs.com/package/kpay-amazfit)

[购买与恢复示例](https://github.com/zepp-health/zml/tree/main/examples/kpay)默认使用测试模式。在 `shared/kpay-config.js` 填入商户应用 ID 后重新构建，即可从手表首页发起测试购买。

收费应用可以按需导入 ZML 的三个 kpay 插件入口，无需额外 npm 依赖。手表 App 发起购买，手机伴生服务向 KiezelPay 查询授权，购买页显示付款码和已购恢复入口。请在 KiezelPay 商户后台注册应用，把示例的 `12345` 换成该应用的 KiezelPay ID。两端使用同一份配置。

在 `app.json` 的 `permissions` 中声明 `data:os.device.info` 和 `device:os.local_storage`。KPay 插件使用本地存储保存手表的授权状态和购买码。在对应 target 的 `module.page.pages` 中加入 `page/kpay/index`，并将 `module.app-side.path` 指向 `app-side/index`。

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

在购买按钮事件里调用 `onBuyPress()` 并处理 Promise 拒绝。`startPurchase()` 成功表示伴生服务已接受请求。用户完成付款后，插件收到授权状态并自动关闭购买页。在业务页面的 `onResume` 中再次调用 `isLicensed()` 读取手表保存的最近一次授权结果。试用期间它仍返回 `false`。

如果需要在等待支付码时显示加载状态，调用 `startPurchase({ waitForCode: true })`。它在收到支付码或确认已授权后完成，获取失败或超时会拒绝。

`trialEnabled` 启用商户端配置的试用期。`testMode` 默认是 `false`，示例为联调显式设为 `true`。发布前将两端切回正式模式，测试和正式授权分别缓存。迁移已有应用时，插件复用伴生端保存的 KiezelPay 账户标识，并向商户服务重新核对已有购买。手表和伴生端需要一起接入这些 ZML 入口。

### 更复杂的例子

查看 [examples/helloworld3](https://github.com/zepp-health/zml/tree/main/examples/helloworld3)
