import { getDeviceInfo } from '@zos/device'
import { getText } from '@zos/i18n'
import ui from '@zos/ui'
import {
  actionBounds,
  actionButton,
  testStatus,
  testTitle,
  updateStatus,
} from '../../../../../shared/action-ui'

export const layout = {
  render(vm) {
    const screen = getDeviceInfo()
    const { width, height } = screen
    testTitle(getText('fileTransferTitle'), screen)
    this.status = testStatus(screen, 0.23, 0.1, getText('readyToTransfer'))

    const imageTop = Math.round(height * 0.35)
    const buttonsTop = Math.round(height * 0.68)
    const gap = Math.round(height * 0.02)
    const size = Math.min(
      Math.round(Math.min(width, height) * 0.34),
      buttonsTop - imageTop - gap,
    )
    this.imagePreview = {
      x: Math.round((width - size) / 2),
      y: imageTop,
      w: size,
      h: size,
      auto_scale: true,
    }
    this.image = ui.createWidget(ui.widget.IMG, {
      ...this.imagePreview,
      src: 'image/logo.png',
    })

    const row = actionBounds(screen, 0.68)
    const buttonGap = Math.round(width * 0.025)
    const half = { ...row, w: Math.floor((row.w - buttonGap) / 2) }
    actionButton(half, getText('sendFile'), () => vm.fileToSide())
    actionButton(
      { ...half, x: half.x + half.w + buttonGap },
      getText('cancel'),
      () => vm.cancelFile(),
      true,
    )
  },
  updateTxtSuccess(fileName) {
    updateStatus(this.status, 'Received: ' + fileName, 'success')
  },
  updateImgSrc(src) {
    this.image.setProperty(ui.prop.MORE, { ...this.imagePreview, src })
  },
  updateProgress({ fileName, progress }) {
    const amount = Number.isFinite(progress) ? ' · ' + progress + '%' : ''
    updateStatus(this.status, fileName + amount)
  },
}
