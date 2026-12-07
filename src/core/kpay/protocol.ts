export const MODEL = 'KPAY_SET_DEVICEMODEL'
export const PURCHASE = 'KPAY_START_PURCHASE'
export const PING = 'KPAY_PING'
export const STATUS = 'KPAY_STATUS'

type KPayConfig = {
  id?: string | number
  trialEnabled?: boolean
  testMode?: boolean
}

export function storageKey(config?: KPayConfig | null) {
  if (!config || !/^[1-9]\d*$/.test(String(config.id)))
    throw new Error('kpay requires a numeric merchant app ID')
  for (const key of ['trialEnabled', 'testMode'] as const) {
    if (config[key] !== undefined && typeof config[key] !== 'boolean')
      throw new TypeError('kpay ' + key + ' must be a boolean')
  }
  return 'zml.kpay.' + config.id + (config.testMode ? '.test' : '.live')
}
