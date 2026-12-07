# ZML 图片传输

在手表打开 **ZML 图片传输 → Download image**。伴生服务下载 Zepp 的 PNG 标志，将其转换为手表支持的格式，再通过蓝牙发送。图片收到后显示在按钮上方。再次下载会替换旧图片，退出会删除示例保存的预览文件。

要发送手机上的文件，先在手表打开 **ZML 图片传输**，再从手机 Zepp App 中该小程序的设置页点 **选择手机文件**。系统文件选择器返回后，伴生服务通过 `onInputFile` 取得临时文件并原样发送。设置页显示发送结果，手表显示收到的文件名。退出手表页面时会删除示例保存的接收副本。

伴生服务已在运行时直接收到文件选择事件。冷启动时由 ZML 在伴生服务初始化后交付同一个回调。

从已准备好构建依赖的仓库根目录执行：

```sh
pnpm run build
cd examples/file-pipeline
pnpm install
zeus build -t 'Amazfit Balance'
```

将示例迁入独立应用时，把 `package.json` 中的 `link:../..` 换成应用使用的 ZML 版本，并复制 `examples/shared` 中的 `action-ui.js` 和 `screen-on.js`，按目标目录调整页面的导入路径。

在 API_LEVEL 3.0 或更高的手表上运行，并保持 Zepp 手机客户端联网、连接手表。普通文件使用 `this.downloadFile(url)`；图片使用 `this.downloadFile(url, { convertImage: true })`。两种调用都返回手表上的文件路径。
