import { getDeviceInfo } from '@zos/device'
import { rmSync } from '@zos/fs'
import { showToast } from '@zos/interaction'
import ui from '@zos/ui'
import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/file-pipeline/page'

BasePage.use(pagePlugin)
Page(
  BasePage({
    build() {
      const { width, height } = getDeviceInfo()
      const size = Math.round(Math.min(width, height) * 0.45)
      const preview = {
        x: Math.round((width - size) / 2),
        y: Math.round(height * 0.12),
        w: size,
        h: size,
        auto_scale: true,
      }
      let image,
        path,
        busy = false,
        active = true
      this.releasePreview = () => {
        active = false
        if (path) rmSync({ path })
      }
      ui.createWidget(ui.widget.BUTTON, {
        x: Math.round(width * 0.16),
        y: Math.round(height * 0.64),
        w: Math.round(width * 0.68),
        h: Math.round(height * 0.14),
        radius: Math.round(width * 0.07),
        normal_color: 0x254666,
        press_color: 0x356b92,
        color: 0xffffff,
        text_size: Math.round(width * 0.055),
        text: 'Download image',
        click_func: async () => {
          if (busy) return
          busy = true
          try {
            showToast({ content: 'Downloading…' })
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
            if (image)
              image.setProperty(ui.prop.MORE, { ...preview, src: path })
            else
              image = ui.createWidget(ui.widget.IMG, { ...preview, src: path })
            if (previous) rmSync({ path: previous })
          } catch (error) {
            if (active) showToast({ content: error?.message || String(error) })
          } finally {
            busy = false
          }
        },
      })
    },
    onDestroy() {
      this.releasePreview?.()
      this.releasePreview = null
    },
  }),
)
