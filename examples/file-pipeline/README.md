# File pipeline

在手表打开 **File pipeline → Download image**。伴生服务下载 Zepp 的 PNG 标志，将其转换为手表支持的格式，再通过蓝牙发送。图片收到后显示在按钮上方。再次下载会替换旧图片，退出会删除示例保存的预览文件。

从已准备好构建依赖的仓库根目录执行：

```sh
npm run build
cd examples/file-pipeline
npm install --offline --no-package-lock --install-links=false
zeus build -t 'Amazfit Balance'
```

在 API_LEVEL 3.0 或更高的手表上运行，并保持 Zepp 手机客户端联网、连接手表。普通文件使用 `this.downloadFile(url)`；图片使用 `this.downloadFile(url, { convertImage: true })`。两种调用都返回手表上的文件路径。
