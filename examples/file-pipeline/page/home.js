import { getDeviceInfo } from '@zos/device'
import { getText } from '@zos/i18n'
import { rmSync } from '@zos/fs'
import { showToast } from '@zos/interaction'
import ui from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/file-pipeline/page'
import { phoneFileSource } from '../shared/phone-file'
import {
  actionBounds,
  actionButton,
  testStatus,
  testTitle,
} from '../../shared/action-ui'
import { keepScreenOn, restoreScreen } from '../../shared/screen-on'

BasePage.use(pagePlugin)
Page(
  BasePage({
    onInit() {
      keepScreenOn()
      this.phoneFiles = new Map()
    },
    build() {
      const screen = getDeviceInfo()
      const { width, height } = screen
      testTitle(getText('appName'), screen)
      const size = Math.round(Math.min(width, height) * 0.34)
      this.previewStyle = {
        x: Math.round((width - size) / 2),
        y: Math.round(height * 0.24),
        w: size,
        h: size,
        auto_scale: true,
      }
      let path,
        busy = false,
        active = true
      this.releasePreview = () => {
        active = false
        if (path) rmSync({ path })
      }
      this.showImage = (src) => {
        if (this.image) this.image.setProperty(ui.prop.MORE, { ...this.previewStyle, src })
        else this.image = ui.createWidget(ui.widget.IMG, { ...this.previewStyle, src })
      }
      actionButton(actionBounds(screen), getText('downloadImage'), async () => {
        if (busy) return
        busy = true
        try {
          showToast({ content: getText('downloading') })
          const next = await this.downloadFile(
            'https://docs.zepp.com/img/logo.png',
            { convertImage: true },
          )
          if (!active) {
            rmSync({ path: next })
            return
          }
          const previous = path
          path = next
          this.showImage(path)
          if (previous) rmSync({ path: previous })
        } catch (error) {
          if (active) showToast({ content: error?.message || String(error) })
        } finally {
          busy = false
        }
      })
      this.phoneFileLabel = testStatus(
        screen,
        0.76,
        0.1,
        this.phoneFileText || getText('noPhoneFile'),
      )
    },
    onReceivedFile(file) {
      if (file.params?.source !== phoneFileSource || this.phoneFiles.has(file))
        return
      const onChange = (event) => {
        const state = event?.data?.readyState ?? file.readyState
        if (!['transferred', 'error', 'canceled'].includes(state)) return
        if (!this.phoneFiles.delete(file)) return
        file.off('change', onChange)
        if (state === 'transferred' && file.filePath) {
          const previous = this.phoneFilePath
          this.phoneFilePath = file.filePath
          this.phoneFileText =
            getText('received') +
            ': ' +
            (file.params.name || file.fileName || getText('phoneFile'))
          if (this.showImage) this.showImage(file.filePath)
          if (previous && previous !== file.filePath) rmSync({ path: previous })
        } else {
          this.phoneFileText = getText('receiveFailed')
        }
        if (this.phoneFileLabel)
          this.phoneFileLabel.setProperty(ui.prop.TEXT, this.phoneFileText)
      }
      this.phoneFiles.set(file, onChange)
      file.on('change', onChange)
      onChange()
    },
    onDestroy() {
      restoreScreen()
      for (const [file, listener] of this.phoneFiles)
        file.off('change', listener)
      this.phoneFiles.clear()
      if (this.phoneFilePath) rmSync({ path: this.phoneFilePath })
      if (this.releasePreview) this.releasePreview()
      this.releasePreview = null
      this.image = null
      this.showImage = null
    },
  }),
)
