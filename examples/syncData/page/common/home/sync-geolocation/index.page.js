import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { Geolocation } from '@zos/sensor'
import { createUpload } from '../upload'
import { keepScreenOn, restoreScreen } from '../../../../../shared/screen-on'

Page(
  BasePage({
    name: 'sync-data-geolocation.page',
    state: {},
    build() {
      keepScreenOn()
      this.log('page build invoked')
      layout.render(this)
    },

    start() {
      if (this.stopSync) return
      const upload = createUpload(this, layout, '/pos')
      if (!upload) return
      const geolocation = new Geolocation()
      const onChange = () => {
        if (this.stopSync !== stopSync) return
        if (geolocation.getStatus() !== 'A') return
        void upload.send({
          lat: geolocation.getLatitude(),
          long: geolocation.getLongitude(),
        })
      }
      const stopSync = () => {
        upload.stop()
        try {
          geolocation.offChange(onChange)
        } finally {
          geolocation.stop()
        }
      }
      this.stopSync = stopSync
      geolocation.onChange(onChange)
      geolocation.start()
    },

    onDestroy() {
      restoreScreen()
      const stop = this.stopSync
      this.stopSync = null
      if (stop) stop()
    },
  }),
)
