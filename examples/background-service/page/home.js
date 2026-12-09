import { getDeviceInfo } from '@zos/device'
import { getText } from '@zos/i18n'
import ui from '@zos/ui'
import { BasePage } from '@zeppos/zml/base/base-page'
import { pagePlugin as globalPlugin } from '@zeppos/zml/3.0/module/global/plugin/page'
import {
  BgService,
  pagePlugin as servicePlugin,
} from '@zeppos/zml/3.0/module/app-service/plugin/page'
import {
  Disposable,
  getModuleDisposer,
  pagePlugin as disposablePlugin,
} from '@zeppos/zml/3.0/module/disposable/plugin/page'
import { dp, sp } from '@zeppos/zml/metrics'
import { servicePath } from '../shared/service'
import { actionButton, testTitle } from '../../shared/action-ui'
import { keepScreenOn, restoreScreen } from '../../shared/screen-on'

BasePage.use(globalPlugin).use(servicePlugin).use(disposablePlugin)

Page(
  BasePage({
    onInit() {
      keepScreenOn()
      getModuleDisposer().registerForDispose(Disposable.create(restoreScreen))
      this.service = BgService.instance(servicePath)
      this.result = getText('chooseAction')
      this.ticks = 0
      this.service.onMessage = (result) => {
        this.result = result
        if (this.renderStatus) this.renderStatus()
      }
      const timer = setInterval(() => {
        this.ticks++
        if (this.renderStatus) this.renderStatus()
      }, 1000)
      getModuleDisposer().registerForDispose(
        Disposable.create(() => {
          clearInterval(timer)
          this.log('Page timer released')
        }),
      )
    },
    build() {
      const screen = getDeviceInfo()
      const { width, height } = screen
      const left = Math.round(width * 0.14)
      const area = width - left * 2
      const gap = Math.min(Math.round(Number(dp(12))), Math.round(width * 0.04))
      const buttonWidth = Math.floor((area - gap) / 2)
      const textSize = Math.round(Number(sp(20)))
      const textStyle = {
        x: left,
        w: area,
        color: 0xffffff,
        align_h: ui.align.CENTER_H,
        align_v: ui.align.CENTER_V,
      }
      testTitle(getText('appName'), screen)
      const status = ui.createWidget(ui.widget.TEXT, {
        ...textStyle,
        y: Math.round(height * 0.24),
        h: Math.round(height * 0.26),
        text_size: textSize,
        text_style: ui.text_style.WRAP,
        text: '',
      })
      this.renderStatus = () => {
        const running = this.service.isRunning
          ? getText('running')
          : getText('stopped')
        status.setProperty(
          ui.prop.TEXT,
          running +
            ' · ' +
            getText('pageTick') +
            ' ' +
            this.ticks +
            '\n' +
            this.result,
        )
      }
      const actions = [
        [getText('start'), () => this.runCommand('start', { label: 'from page' })],
        [
          getText('postEvent'),
          () => this.runCommand('postEvent', { label: 'A & B' }),
        ],
        [getText('message'), () => this.sendMessage()],
        [getText('stop'), () => this.runCommand('stop', {})],
      ]
      actions.forEach(([text, click_func], index) => {
        actionButton(
          {
            x: left + (index % 2) * (buttonWidth + gap),
            y: Math.round(height * (index < 2 ? 0.52 : 0.66)),
            w: buttonWidth,
            h: Math.round(height * 0.11),
          },
          text,
          click_func,
          index > 0,
        )
      })
      this.renderStatus()
    },
    runCommand(command, params) {
      if (this.pending) return
      const pending = getText('commandPending')
      this.pending = true
      this.result = pending
      this.renderStatus()
      this.service[command](params, ({ error }) => {
        this.pending = false
        if (error) this.result = error.message
        else if (command === 'stop') this.result = getText('stopComplete')
        else if (this.result === pending) this.result = getText('commandComplete')
        this.renderStatus()
      })
    },
    sendMessage() {
      if (this.pending) return
      if (!this.service.isRunning) {
        this.result = getText('startFirst')
        this.renderStatus()
        return
      }
      this.result = getText('waitingReply')
      this.service.postMessage('Hello')
      this.renderStatus()
    },
  }),
)
