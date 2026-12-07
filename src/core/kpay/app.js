import { _r } from '../../shared/platform.js'
import { MODEL, PURCHASE, PING, STATUS, storageKey } from './protocol.js'

export function appPlugin(_, config) {
  const key = storageKey(config)
  if (!config.dialogPath) throw new Error('kpay requires a dialogPath')
  let api,
    notify,
    onBle,
    dialog,
    opening = false
  let active = false
  return {
    onCreate() {
      active = true
      const storage = _r('@zos/storage').localStorage
      const model = _r('@zos/device').getDeviceInfo().deviceSource
      const announce = () =>
        this.request({
          method: MODEL,
          scope: key,
          params: { deviceModel: model },
        })
      const report = (error) => this.error(error)
      const read = () => ({
        status: storage.getItem(key + '.status'),
        paymentCode: storage.getItem(key + '.code') || '',
      })
      api = {
        isLicensed: () => read().status === 'licensed',
        startPurchase: async ({ waitForCode = false } = {}) => {
          if (!active) throw new Error('kpay App destroyed')
          await this.request({
            method: PURCHASE,
            scope: key,
            params: waitForCode
              ? { deviceModel: model, waitForCode }
              : { deviceModel: model },
          })
        },
        attachDialog(listener) {
          dialog = listener
          opening = false
          listener(read())
          return () => {
            if (dialog === listener) dialog = null
          }
        },
      }
      notify = (message) => {
        if (message?.scope !== key) return
        if (message.method === PING) {
          this.request({ method: PING, scope: key }).catch(report)
          return
        }
        if (message?.method !== STATUS) return
        const data = message.data
        if (typeof data?.status !== 'string') return
        const paymentCode =
          data.status === 'licensed' ? '' : String(data.paymentCode ?? '')
        storage.setItem(key + '.code', paymentCode)
        storage.setItem(key + '.status', data.status)
        if (dialog) dialog({ status: data.status, paymentCode })
        else if (paymentCode && !opening) {
          opening = true
          try {
            _r('@zos/router').push({ url: config.dialogPath })
          } catch (error) {
            opening = false
            throw error
          }
        }
      }
      onBle = (connected) => {
        if (connected) announce().catch(report)
      }
      this.messaging.onCall(notify).onBleChanged(onBle)
      this.globalData.kpay = api
      announce().catch(report)
    },
    onDestroy() {
      active = false
      if (notify) this.messaging.offOnCall(notify)
      if (onBle) this.messaging.offOnBleChanged(onBle)
      if (this.globalData.kpay === api) delete this.globalData.kpay
      dialog = null
    },
  }
}
appPlugin.pluginId = 'zml.kpay'
appPlugin.requires = ['zml.messaging']
