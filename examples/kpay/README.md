# kpay 支付示例

本示例用 ZML 插件演示 Zepp OS 小程序的购买、试用和已购恢复流程，依据 [KiezelPay 官方 Amazfit SDK 2.0.4](https://www.npmjs.com/package/kpay-amazfit/v/2.0.4) 的手表端和伴生端接口编写。仅支持小程序，不支持表盘。

1. 在 [KiezelPay 商户后台](https://www.kiezelpay.com/)注册应用，将其 KiezelPay 应用 ID 填入 [shared/kpay-config.js](./shared/kpay-config.js) 的 `id`，保留 `testMode: true`。手表和手机读取同一份配置。ID 留空时，首页只显示配置提示。
2. 从已准备好构建依赖的 ZML 仓库根目录执行以下命令。示例依赖当前仓库构建的 ZML，付款功能无需另外安装 SDK。

   ```sh
   pnpm run build
   cd examples/kpay
   pnpm install
   zeus build -t 'Amazfit Balance'
   ```

3. 在手表打开 **ZML 支付测试 → Buy or restore**，保持手表与 Zepp 手机客户端连接。购买页会显示购买码。首次测试购买时，在手机打开[付款页](https://kzl.io/code)并输入该码。恢复已购时，在[恢复页](https://kzl.io/unlock)输入手表当前显示的码和原购买邮箱。伴生端收到授权确认后，手表返回首页，显示 **Premium unlocked**。
4. 要体验试用，在商户后台配置试用时长，将 `trialEnabled` 改为 `true` 并重新构建。试用期间也可点 **Buy or restore** 提前购买。正式发布前将 `testMode` 改为 `false` 并重新构建，测试购买仅在测试模式生效。

手表 [App 入口](./app.js)注册支付插件，[伴生服务](./app-side/index.js)查询授权。[首页](./page/home.js)发起购买并在返回时读取授权，[购买页](./page/kpay/index.js)由插件管理购买码、恢复地址和关闭时机。

## 本地授权联调

在仓库根目录执行 `node examples/test-server.mjs <Mac 的局域网 IP>`。把打印的地址放进 `shared/kpay-config.js` 的 `testServerUrl`，将 `id` 设为 `9001000843`，保留 `testMode: true`，再构建安装。让手机能访问这个局域网地址。在手表点 **Buy or restore** 并确认显示测试码 `002345`，然后在服务器终端输入 `approve`。下次查询会返回测试授权，手表应显示 **Premium unlocked**。测试授权只覆盖示例的状态流转，真实支付和商户恢复需使用 KiezelPay 测试商户。回到商户测试时清空 `testServerUrl` 并恢复商户 ID。
