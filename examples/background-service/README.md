# ZML 后台服务测试

示例在手表上启动 App Service，并验证页面与服务之间的事件和消息。需要支持后台服务的 Zepp OS 3.0+ 设备。

从 ZML 仓库根目录构建本地库，再安装示例依赖和打包。

```sh
pnpm run build
cd examples/background-service
pnpm install
zeus build -t 'Amazfit T-Rex 3 Pro (44mm)'
```

在手表打开 **ZML 后台服务测试**。

1. 点 **Start**，如有提示则授予后台服务权限。状态应变为 **Running**，并显示 `Started: from page`。
2. 点 **Post event**。运行中的服务应回复 `Event: A & B`，包含原样解码后的启动参数。
3. 点 **Message**。页面发送 `Hello`，服务回复 `Message: Hello`。
4. 点 **Stop**。状态应变为 **Stopped**。先拒绝权限也可以验证错误提示。
5. 退出页面时，页面的 Disposable 释放计时器，日志出现 `Page timer released`。重新进入时 **Page tick** 从零开始。可用 **Stop** 单独停止服务。

服务使用清单中的 `app-service/demo` 路径。页面通过 `BgService.instance()` 取得服务句柄，服务用 `onInit`、`onEvent` 和 `BgService.onMessage` 分别处理启动、事件和消息。
