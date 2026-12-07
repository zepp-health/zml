import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { push } from '@zos/router'
import { keepScreenOn, restoreScreen } from '../../../../../shared/screen-on'

Page(
  BasePage(
  {
    name: 'index.page',
    state: {
      a: 1
    },
    build() {
      layout.render(this)
    },

    onInit() {
      keepScreenOn()
    },

    goBlePage() {
      push({
        url: 'page/common/home/ble-data-send/index.page',
      })
    },

    goBleHttp() {
      push({
        url: 'page/common/home/ble-http-proxy/index.page',
      })
    },

    goFilePage() {
      push({
        url: 'page/common/home/ble-file-transfer/index.page',
      })
    },

    onDestroy() {
      restoreScreen()
    },
  }
  ),
)
