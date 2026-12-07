import { BaseSideService } from '@zeppos/zml/base-side'

AppSideService(
  BaseSideService({
    onInit() {
      this.log('app side service invoke onInit')
    },
    onRun() {
      this.log('app side service invoke onRun')
    },
    onDestroy() {
      this.log('app side service invoke onDestroy')
    },
    getDataFromDevice() {
      return this.request({
        method: 'your.method2',
        params: {
          param1: 'param1',
          param2: 'param2',
        },
      })
        .then((result) => {
          this.log('request result=>', JSON.stringify(result))
          return result
        })
        .catch((error) => {
          this.error('request failed=>', error?.message || String(error))
        })
    },
    notifyDevice() {
      return this.call({
        method: 'your.method4',
        params: {
          param1: 'param1',
          param2: 'param2',
        },
      })
        .then(() => this.log('notify sent'))
        .catch((error) => this.error('BLE call failed: %s', error.message))
    },
    onSettingsChange({ key }) {
      if (key === 'ble:request') {
        this.getDataFromDevice()
      } else if (key === 'ble:notify') {
        this.notifyDevice()
      }
    },
    onRequest(req, res) {
      if (req.method === 'your.method1') {
        this.debug('receive request=>', req)
        res(null, {
          test: 'test',
        })
      } else {
        res('error happened')
      }
    },
    onCall(req) {
      this.debug('receive call=>', req)
      if (req.method === 'mobile.request') {
        this.getDataFromDevice()
      } else if (req.method === 'mobile.call') {
        this.notifyDevice()
      }
    },
  }),
)
