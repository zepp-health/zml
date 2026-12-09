import { BaseSideService } from '@zeppos/zml/base-side'
import { sidePlugin } from '@zeppos/zml/kpay/side'
import { kpayConfig } from '../shared/kpay-config'

if (kpayConfig.id) BaseSideService.use(sidePlugin, kpayConfig)

const { id, testMode, testServerUrl } = kpayConfig
if (testMode && String(id) === '9001000843' && testServerUrl) {
  BaseSideService.use((service) => {
    const { fetch } = service
    return {
      fetch(options) {
        if (!options.url.startsWith('https://api.kiezelpay.com/api/v3/status?'))
          return fetch.call(this, options)

        // Use the local fixture without forwarding the SDK account token.
        return fetch.call(this, {
          method: 'GET',
          url: testServerUrl.replace(/\/$/, '') + '/api/v3/status?appid=' + id + '&test=true',
        })
      },
    }
  })
}

AppSideService(BaseSideService())
