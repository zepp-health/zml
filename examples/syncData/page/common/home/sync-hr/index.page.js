import { BasePage } from '@zeppos/zml/base-page'
import { layout } from 'zosLoader:./index.[pf].layout.js'
import { HeartRate } from '@zos/sensor'
import { createUpload } from '../upload'
import { keepScreenOn, restoreScreen } from '../../../../../shared/screen-on'

Page(
  BasePage({
    name: 'sync-data-hr.page',
    state: {},
    build() {
      keepScreenOn()
      this.log('page build invoked')
      layout.render(this)
    },

    start() {
      if (this.stopSync) return
      const upload = createUpload(this, layout, '/hr')
      if (!upload) return
      const heartRate = new HeartRate()
      const onChange = () => {
        if (this.stopSync !== stopSync) return
        const hr = heartRate.getCurrent()
        if (hr > 0) void upload.send({ hr })
      }
      const stopSync = () => {
        upload.stop()
        heartRate.offCurrentChange(onChange)
      }
      this.stopSync = stopSync
      heartRate.onCurrentChange(onChange)
    },

    onDestroy() {
      restoreScreen()
      const stop = this.stopSync
      this.stopSync = null
      if (stop) stop()
    },
  }),
)
