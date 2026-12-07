import { _r } from '../../shared/platform.ts'
import { MODEL, PURCHASE, PING, STATUS, storageKey } from './protocol.ts'

export type KPayState = { status: string; paymentCode: string }
export type KPayApi = {
  isLicensed(): boolean
  startPurchase(opts?: { waitForCode?: boolean }): Promise<void>
  attachDialog(listener: (state: KPayState) => void): () => void
}

interface KPayMessage {
  scope?: unknown
  method?: unknown
  data?: {
    status?: unknown
    paymentCode?: unknown
  }
}

interface KPayAppMessaging {
  onCall(cb: (message: unknown) => void): this
  offOnCall(cb: (message: unknown) => void): this
  onBleChanged(cb: (connected: boolean) => void): this
  offOnBleChanged(cb: (connected: boolean) => void): this
}

export interface KPayAppHost {
  globalData: {
    kpay?: KPayApi
    [key: string]: unknown
  }
  messaging: KPayAppMessaging
  request(data: unknown): Promise<unknown>
  error(...args: unknown[]): void
}

export function appPlugin(
  _: unknown,
  config: { id: string | number; dialogPath: string; testMode?: boolean },
) {
  const key = storageKey(config)
  if (!config.dialogPath) throw new Error('kpay requires a dialogPath')
  let api: KPayApi | undefined,
    notify: ((message: unknown) => void) | undefined,
    onBle: ((connected: boolean) => void) | undefined,
    dialog: ((state: KPayState) => void) | null = null,
    opening = false
  let active = false
  return {
    onCreate(this: KPayAppHost) {
      active = true
      const storage = _r('@zos/storage').localStorage
      const model = _r('@zos/device').getDeviceInfo().deviceSource
      const announce = () =>
        this.request({
          method: MODEL,
          scope: key,
          params: { deviceModel: model },
        })
      const report = (error: unknown) => this.error(error)
      const read = (): KPayState => {
        const rawStatus = storage.getItem(key + '.status')
        const rawCode = storage.getItem(key + '.code')
        return {
          status: typeof rawStatus === 'string' ? rawStatus : '',
          paymentCode: typeof rawCode === 'string' ? rawCode : '',
        }
      }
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
      notify = (message: unknown) => {
        if (typeof message !== 'object' || message === null) return
        const msg = message as KPayMessage
        if (msg.scope !== key) return
        if (msg.method === PING) {
          this.request({ method: PING, scope: key }).catch(report)
          return
        }
        if (msg.method !== STATUS) return
        const data = msg.data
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
      onBle = (connected: boolean) => {
        if (connected) announce().catch(report)
      }
      this.messaging.onCall(notify).onBleChanged(onBle)
      this.globalData.kpay = api
      announce().catch(report)
    },
    onDestroy(this: KPayAppHost) {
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
