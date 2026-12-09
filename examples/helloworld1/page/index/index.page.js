import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { keepScreenOn, restoreScreen } from '../../../shared/screen-on'

Page(
  BasePage({
    name: 'index.page',
    state: {},
    build() {
      layout.render(this)
    },

    onInit() {
      this.active = true
      keepScreenOn()
      this.log('page onInit invoked')
    },

    getDataFromNetwork() {
      return this.httpRequest({
        method: 'get',
        url: 'https://bible-api.com/john%203:16',
      })
        .then((result) => {
          if (!this.active) return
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
          if (!this.active) return
          const message = error?.message || String(error)
          layout.updateTxtError(message)
          this.error('HTTP request failed: %s', message)
        })
    },

    onDestroy() {
      this.active = false
      restoreScreen()
      this.log('page onDestroy invoked')
    },
  }),
)
