import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { getText } from '@zos/i18n'
import { keepScreenOn, restoreScreen } from '../../../shared/screen-on'

Page(
  BasePage({
    name: 'index.page',
    state: {},
    build() {
      layout.render(this)
    },

    onInit() {
      keepScreenOn()
      this.log('page onInit invoked')
    },

    onDestroy() {
      restoreScreen()
      this.log('page onDestroy invoked')
    },

    getDataFromMobile() {
      layout.showResult(getText('requestingPhone'))
      return this.request({
        method: 'your.method1',
        params: {
          param1: 'param1',
          param2: 'param2',
        },
      })
        .then((result) => {
          const text = getText('requestOk') + ': ' + JSON.stringify(result)
          layout.showResult(text, 'success')
          this.log('result=>', text)
        })
        .catch((error) => this.reportFailure(getText('requestFailed'), error))
    },

    notifyMobile() {
      layout.showResult(getText('notifyingPhone'))
      return this.call({
        method: 'your.method3',
        params: {
          param1: 'param1',
          param2: 'param2',
        },
      })
        .then(() => {
          layout.showResult(getText('notifySent'), 'success')
          this.log('notify sent')
        })
        .catch((error) => this.reportFailure(getText('notifyFailed'), error))
    },

    reportFailure(prefix, error) {
      const message = error?.message || String(error)
      layout.showResult(prefix + ': ' + message, 'error')
      this.error('BLE message failed: %s', message)
    },

    onRequest(req, res) {
      this.log('request from phone=>', JSON.stringify(req))
      res(null, {
        test: 1,
        method: req.method,
      })
      layout.showResult(
        getText('requestFromPhone') + ': ' + (req?.method || 'request'),
        'success',
      )
    },

    onCall(req) {
      this.log('call from phone=>', JSON.stringify(req))
      layout.showResult(
        getText('notifyFromPhone') + ': ' + (req?.method || 'call'),
        'success',
      )
    },
  }),
)
