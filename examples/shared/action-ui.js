import { getDeviceInfo } from '@zos/device'
import ui from '@zos/ui'

export function actionBounds({ width, height }, top = 0.64) {
  return {
    x: Math.round(width * 0.16),
    y: Math.round(height * top),
    w: Math.round(width * 0.68),
    h: Math.round(height * 0.11),
  }
}

export function actionButton(bounds, text, click_func, secondary = false) {
  return ui.createWidget(ui.widget.BUTTON, {
    ...bounds,
    text,
    click_func,
    radius: Math.round(bounds.h / 2),
    text_size: Math.round(bounds.h * 0.39),
    color: secondary ? 0xf2f6fa : 0x112820,
    normal_color: secondary ? 0x263847 : 0x7ae4bb,
    press_color: secondary ? 0x3e5669 : 0x52c299,
  })
}

export function testTitle(
  title,
  { width, height } = getDeviceInfo(),
  top = 0.12,
) {
  ui.createWidget(ui.widget.TEXT, {
    x: Math.round(width * 0.14),
    y: Math.round(height * top),
    w: Math.round(width * 0.72),
    h: Math.round(height * 0.11),
    text: title,
    color: 0xf2f6fa,
    text_size: Math.round(width * 0.055),
    align_h: ui.align.CENTER_H,
    align_v: ui.align.CENTER_V,
    text_style: ui.text_style.WRAP,
  })
}

export function testMenu(title, actions) {
  const screen = getDeviceInfo()
  testTitle(title, screen)
  actions.forEach(([label, onPress], index) => {
    actionButton(
      actionBounds(screen, 0.28 + index * 0.134),
      label,
      onPress,
      index > 0,
    )
  })
}

export function testStatus({ width, height }, top, span, text = '') {
  return ui.createWidget(ui.widget.TEXT, {
    x: Math.round(width * 0.18),
    y: Math.round(height * top),
    w: Math.round(width * 0.64),
    h: Math.round(height * span),
    text,
    color: 0xb9cbd4,
    text_size: Math.round(width * 0.043),
    align_h: ui.align.CENTER_H,
    align_v: ui.align.CENTER_V,
    text_style: ui.text_style.WRAP,
  })
}

export function actionScreen(title, initialText, label, onPress) {
  const screen = getDeviceInfo()
  testTitle(title, screen)
  const status = testStatus(screen, 0.26, 0.34, initialText)
  actionButton(actionBounds(screen), label, onPress)
  return status
}

export function updateStatus(status, text, tone) {
  const colors = { success: 0x7ae4bb, error: 0xffaaa0 }
  status.setProperty(ui.prop.TEXT, text)
  status.setProperty(ui.prop.COLOR, colors[tone] || 0xb9cbd4)
}
