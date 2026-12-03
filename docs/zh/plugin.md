---
outline: deep
---

# 插件系统架构

ZML 的插件由宿主管理。设备应用使用 `BaseApp`，页面使用 `BasePage`，手机伴生服务使用 `BaseSideService`。三个构造器各自保存注册表。每次调用构造器，都会创建一组属于该实例的插件钩子。

## 三个层次

| 层次 | 代码入口 | 职责与生命周期 |
| --- | --- | --- |
| 宿主 | `BaseApp`、`BasePage`、`BaseSideService` | 选择默认插件，定义自己的生命周期钩子。相同插件 ID 可以分别用于 App 和 Page。 |
| 插件加载器 | `src/core/common/plugin-service.js` 中的 `use` 和 `handle` | 保存工厂、参数和依赖，为每个宿主计算安装顺序。在创建实例时按序安装普通方法，收集生命周期钩子。 |
| 实例生命周期 | 同一文件中的 `installLifecycle` | 保存本实例的钩子列表，按运行时实例记录已经启动到哪个插件，从而支持中途失败回收和重复销毁。 |

插件作者负责自己取得的资源。例如，App 的消息插件持有设备连接，页面消息插件使用该连接并持有本页的请求和订阅。页面销毁时释放本页的请求和订阅，App 销毁时关闭连接。对象插件的普通字段会浅拷贝到实例；每页各自需要的可变集合应在工厂或启动钩子中创建。

## 安装过程

| 阶段 | 行为 |
| --- | --- |
| 注册 | `Base.use(plugin, ...args)` 接受工厂函数或对象。相同插件引用和相同参数重复注册只保留一次。 |
| 排序 | 创建实例时检查同一宿主中的依赖。每一步都从依赖已满足的插件中选最早注册的一个。注册表发生变化后，下一个实例会重新排序。 |
| 安装 | 按排序结果调用工厂。工厂收到实例选项及注册参数，也可以直接修改选项。返回对象的普通方法立即合并到选项中，后续工厂可以使用。对象插件在自己的安装位置合并。普通方法同名时，后安装的实现生效。 |
| 启动和运行 | App 的 `onCreate`、页面和伴生服务的 `onInit`，以及页面的 `build`、`onResume` 和伴生服务的 `onRun`，均按安装顺序调用插件，再调用业务钩子。 |
| 暂停和销毁 | 先执行业务钩子，再逆序执行插件钩子。消费者可以在提供方仍然有效时解除订阅。销毁中出现异常，剩余清理继续执行，最后向调用方抛出首个错误。 |

同一实例销毁后再启动时，加载器按该实例原有的安装顺序重新执行工厂，重新取得资源。排序结果可以在同一构造器上复用。工厂返回值、生命周期状态和资源属于实例。在工厂执行期间调用 `use()`，新增注册从下一个实例起生效。

## 声明同一宿主内的依赖

在注册前给工厂设置 `pluginId` 和可选的 `requires`。ID 采用稳定字符串，独立打包的插件也能互相引用。每个 ID 在一个宿主中只能对应一条注册记录。对象插件按 `use()` 顺序安装；需要声明 ID 的对象可以通过工厂返回。

```js
import { BasePage } from '@zeppos/zml/base-page'

function preferences() {
  return {
    unit() { return 'km' },
  }
}
preferences.pluginId = 'weather.preferences'

function distanceLabel(page) {
  const unit = page.unit()
  return {
    formatDistance(value) { return value + ' ' + unit },
  }
}
distanceLabel.pluginId = 'weather.distance'
distanceLabel.requires = ['weather.preferences']

BasePage.use(distanceLabel).use(preferences)
Page(BasePage({
  build() { this.log(this.formatDistance(5)) },
}))
```

示例中先注册了 `distanceLabel`，安装时先执行 `preferences`。提供方返回的 `unit()` 在消费者工厂中已经可用。若提供方在 `onInit` 中打开文件或连接设备，消费者应在自己的 `onInit` 或之后使用该资源。依赖排序只保证同步钩子的调用顺序，异步就绪需要提供方暴露 Promise，由消费者等待。

## 内置插件与跨宿主依赖

| 消费方 | 提供方与可用时机 |
| --- | --- |
| 页面消息、文件传输 | 对应的 App 插件在 `onCreate` 中把 `messaging`、`fileTransferLib` 写入 `globalData`。页面插件在 `onInit` 中读取。完整的 App、Page 入口会注册各自的插件。 |
| 页面 Disposable | 同一页的 `zml.global` 工厂准备页面作用域。App 端还需注册 Disposable App 插件以提供 `$m.Dispose`。页面插件和辅助模块可以提前导入。安装页面工厂、构造 Disposable 类或读取 App 的错误类型时才需要该能力。 |
| 页面及后台服务的 BgService | 入口可以提前导入。首次调用 `BgService.instance(url)` 或安装消费者工厂时，App 必须已经通过后台服务插件提供 `$m.BgService`。页面和后台服务按运行时模块 ID 各自持有订阅。 |
| 伴生端消息 | `zml.messaging` 依赖同宿主的 `zml.logger`。基础伴生服务入口已经注册日志插件。 |

`requires` 解析当前宿主已注册的插件。跨宿主能力由对应入口显式安装。使用精简的 `base/base-app` 和 `base/base-page` 搭配页面 Disposable 时，需分别注册 `3.0/module/global/plugin/app` 的 `appPlugin` 和 `3.0/module/global/plugin/page` 的 `pagePlugin`，两个路径均位于包 `@zeppos/zml` 下。

## 故障与资源归属

- ID 冲突在注册时报错。缺少依赖或出现循环时，创建实例会在第一个工厂执行前失败。错误包含缺少的 ID 或循环路径。
- 声明了 `pluginId` 的工厂抛错时，安装停止，原始错误返回调用方。未声明 ID 的旧式工厂沿用原有的错误处理：记录异常，继续安装后续插件。
- 在启动钩子中取得的资源，在同一插件的 `onDestroy` 中释放。启动中途失败时，已进入启动钩子的插件会逆序清理。只在工厂阶段取得资源的插件可以仅返回 `onDestroy`，后续安装失败时也会调用它。工厂在返回钩子前自身抛错，需要自行清理已经取得的资源。

完整伴生入口 `@zeppos/zml/base-side` 会注册文件系统插件。业务通过 `onInputFile(event)` 接收选中文件。文件选择或设置变更触发冷启动时，先执行业务初始化，再依次投递启动事件和随后到达的事件。

设备端的 Disposable 是可选插件。App 和 Page 分别注册对应的 Disposable 插件后，业务可以向各自的 disposer 注册清理对象。页面正常退出或启动回滚时释放本页资源，并从 App 注销。使用同版 App 和 Page 插件时，App 先退出也会释放仍在登记的页面资源。`Disposable.create(fn)` 在首次释放时清空回调引用，重复释放只执行一次。消息、文件传输、后台服务及伴生服务订阅由各插件自己的销毁钩子管理。

## 设备端 App Service 通信与权限

在 `app.json` 声明 `device:os.bg_service`，并将服务文件列入 `app-service.services`。页面通过 `BgService.instance(file)` 取得句柄，`file` 与清单内的路径一致。

- `handle.start(params, cb)` 和 `handle.postEvent(params, cb)` 先检查权限。获准后再查询运行状态，首次启动的参数进入服务的 `onInit`，运行中的服务通过 `onEvent` 收到参数。ZML 保留查询参数 `_u`、`_s` 和 `_a`。同一文件的原生命令按序执行。
- `handle.postMessage(data)` 将数据交给对应文件的活动服务，服务通过 `BgService.onMessage` 接收。服务的 `BgService.postMessage(data)` 通知订阅该文件的所有页面。接收方需要先完成初始化并注册回调。
- ZML 启动服务时会传入文件路径。如果服务可能由系统恢复或由原生 API 直接启动，在服务入口使用 `BasePage.use(appServicePlugin, 'app-service/main.bg-service')` 指定清单路径。服务端从业务 `onInit` 起可以使用消息接口。
- 重叠的相同权限申请共享一次正在进行的授权交互。`stop` 会取消该文件仍在等待的启动请求。查询状态和停止服务均不会弹出权限申请；已有权限才能执行原生停止操作。页面销毁会释放该页的回调，后台服务可继续运行。

## 文件和消息的回调归属

- 文件到达时若没有 `onReceivedFile` 接收者，文件保存在原生收件箱，受平台队列容量限制。第一个接收者注册后，插件在当前同步初始化结束后按入队顺序补发。手表在传输开始时收到通知，伴生服务在文件完成后收到通知。补收的手表文件可能已完成，可直接检查 `file.readyState`。
- `sendFile(path, params?)` 返回原生传输任务。页面销毁会解除页面的收件订阅。业务代码若在任务上注册了 `progress` 或 `change` 回调，应保存回调引用，在页面销毁时调用任务的 `off` 释放。
- 多个伴生服务共享连接时，最早启动且仍存活的实例负责内置 HTTP 代理。自定义请求会分发给已注册 `onRequest` 的存活实例，首个有效回复生效。处理不同方法的实例应只回复自己负责的方法。没有处理器时，请求方会收到错误。
- 出站请求和入站回复都属于发起或处理它们的实例。页面销毁后，该页待完成的请求会拒绝，业务代码保留的旧回复函数也会失效，即使同一页面随后重新打开。
