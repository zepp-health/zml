import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/file-pipeline/side'
import { phoneFileSource, readSelection, selectionKey } from '../shared/phone-file'

BaseSideService.use(sidePlugin)

AppSideService(
  BaseSideService({
    onInit() {
      this.phoneTransfers = new Map()
    },
    async onInputFile({ filePath, fileName, params } = {}) {
      const { source, id } = params || {}
      if (source !== phoneFileSource || typeof id !== 'string') return
      if (this.phoneTransfers.has(filePath)) return
      const selection = readSelection(this.settings)
      const name =
        fileName || (selection?.id === id && selection.name) || '手机文件'
      const report = (status) => {
        const current = readSelection(this.settings)
        if (!current || current.id === id)
          this.settings.setItem(selectionKey, JSON.stringify({ id, name, status }))
      }
      if (
        typeof filePath !== 'string' ||
        !/^data:\/\/temp\/(?!\.{1,2}$)[A-Za-z0-9_.-]+$/.test(filePath)
      ) {
        report('没有取得手机文件')
        return
      }
      const removeCopy = async () => {
        try {
          await fs.removeFile(filePath)
        } catch (error) {
          this.error('Cannot remove selected file copy: %s', error.message)
        }
      }

      let task
      let convertedPath
      // image.convert picks the decoder from the extension, so keep the real one.
      const ext = /\.[a-z0-9]+$/i.exec(fileName || '')?.[0] || '.jpg'
      const namePath = 'data://download/zml-phone-source' + ext
      try {
        report('正在转换图片…')
        const data = await fs.readFile(filePath)
        await fs.writeFile(namePath, data)
        const result = await this.convert({
          filePath: namePath,
          targetFilePath: 'data://download/zml-phone-image.png',
        })
        convertedPath = result?.targetFilePath
        if (!convertedPath) throw new Error('图片转换失败')
        report('正在发送到手表…')
        task = this.sendFile(convertedPath, { source: phoneFileSource, name })
      } catch (error) {
        report('发送失败：' + (error?.message || String(error)))
        void fs.removeFile(namePath)
        if (convertedPath) void fs.removeFile(convertedPath)
        void removeCopy()
        return
      }

      const detach = () => {
        if (!this.phoneTransfers.delete(filePath)) return false
        task.off('change', onChange)
        return true
      }
      const onChange = (event) => {
        const state = event?.data?.readyState ?? task.readyState
        if (!['transferred', 'error', 'canceled'].includes(state) || !detach())
          return
        try {
          if (state === 'transferred') report('已发送到手表')
          else if (state === 'canceled') report('发送已取消')
          else report('发送失败：' + (task.errMsg || '请检查手表连接'))
        } finally {
          void fs.removeFile(namePath)
          if (convertedPath) void fs.removeFile(convertedPath)
          void removeCopy()
        }
      }
      this.phoneTransfers.set(filePath, async () => {
        if (!detach()) return
        try {
          await task.cancel()
        } finally {
          try {
            report('发送已取消')
          } finally {
            void fs.removeFile(namePath)
            if (convertedPath) void fs.removeFile(convertedPath)
            await removeCopy()
          }
        }
      })
      task.on('change', onChange)
      onChange()
    },
    onDestroy() {
      for (const cancel of this.phoneTransfers.values()) {
        cancel().catch((error) =>
          this.error('Cannot cancel phone transfer: %s', error.message),
        )
      }
    },
  }),
)
