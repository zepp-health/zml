import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { keepScreenOn, restoreScreen } from '../../../../../shared/screen-on'

Page(
  BasePage({
    name: 'ble-http-proxy.page',
    state: {},
    build() {
      this.log('page build invoked')
      layout.render(this)
    },

    onInit() {
      keepScreenOn()
      this.log('page onInit invoked')
    },

    readAsync() {
      return this.httpRequest({
        method: 'get',
        url: 'https://bible-api.com/john%203:16',
      })
        .then((result) => {
          if (!(result.status >= 200 && result.status < 300))
            throw new Error('HTTP ' + result.status)
          let body = result.body
          if (typeof body === 'string') {
            try {
              body = JSON.parse(body)
            } catch {
              layout.updateTxtSuccess(body)
              return
            }
          }
          const text = body?.verses?.[0]?.text ?? body?.text
          layout.updateTxtSuccess(text ? String(text) : JSON.stringify(body))
          this.log('result=>%j', result)
        })
        .catch((error) => {
          layout.updateTxtError(error.message)
          this.error('error=>%j', error)
        })
    },

    onDestroy() {
      restoreScreen()
      this.log('page onDestroy invoked')
    },
  }),
)
