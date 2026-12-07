import { MODEL, PURCHASE, PING, STATUS, storageKey } from './protocol.js'

const sessions = new WeakMap()
const retryMs = 30000
const codeWaitMs = 20000
const day = 86400000

function accountToken(storage) {
  let token = storage.getItem('KPAY_ACCOUNTTOKEN')
  if (!token) {
    token =
      globalThis.crypto?.randomUUID?.() ??
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const n = Math.floor(Math.random() * 16)
        return (c === 'x' ? n : (n & 3) | 8).toString(16)
      })
    storage.setItem('KPAY_ACCOUNTTOKEN', token)
  }
  return token
}

function session(messaging, config, key) {
  const owners = new Set()
  const releases = []
  const storage = settings.settingsStorage
  const host = () => owners.values().next().value
  const token = accountToken(storage)
  let installed = Number(storage.getItem(key + '.installed'))
  if (!(installed > 0)) {
    installed = Number(storage.getItem('KPAY_INSTALLTIMESTAMP')) || Date.now()
    storage.setItem(key + '.installed', String(installed))
  }
  let cache = {}
  try {
    cache = JSON.parse(storage.getItem(key) || '{}') || {}
  } catch {
    // A damaged cache is refreshed from the merchant service.
  }
  // Revalidate an existing SDK purchase with the merchant before importing its status.
  let restore = !cache.status && storage.getItem('KPAY_ISLICENSED') === 'true'
  let model = storage.getItem('KPAY_DEVICEMODEL')
  let timer,
    waiting = false,
    busy = false,
    purchasing = false,
    purchase

  function finishPurchase(pending, error) {
    if (!pending || pending !== purchase) return
    purchase = undefined
    clearTimeout(pending.timer)
    if (error) purchasing = false
    Promise.resolve()
      .then(() => pending.reply(error, !error))
      .catch(() => {}) // A disconnected watch will time out its own request.
  }

  function schedule(ms) {
    clearTimeout(timer)
    // Long trials can exceed the maximum delay supported by setTimeout.
    timer = setTimeout(check, Math.min(ms, 2147483647))
  }
  function send(method, data) {
    return host().call({ method, scope: key, data })
  }
  function check() {
    if (!owners.size || busy || !model) return
    if (
      cache.model === model &&
      cache.status === 'licensed' &&
      cache.validUntil > Date.now()
    ) {
      purchasing = false
      const pending = purchase
      send(STATUS, { status: 'licensed' }).then(
        () => finishPurchase(pending),
        (error) => {
          finishPurchase(pending, error)
          if (owners.size) schedule(retryMs)
        },
      )
      return
    }
    if (
      !purchasing &&
      cache.model === model &&
      config.trialEnabled &&
      cache.trialUntil > Date.now()
    ) {
      schedule(cache.trialUntil - Date.now())
      return
    }
    if (
      !restore &&
      !purchasing &&
      !config.trialEnabled &&
      cache.status !== 'licensed'
    )
      return
    waiting = true
    schedule(retryMs)
    send(PING).catch(() => {}) // The next ping retries after a disconnect.
  }
  async function refresh() {
    const manual = purchasing
    const pending = manual ? purchase : undefined
    const requestedModel = model
    const params = {
      appid: config.id,
      accounttoken: token,
      platform: 'zepp',
      device: model,
      partnumber: model,
      test: config.testMode === true,
      skiptrial: manual || !config.trialEnabled,
      nocache: Date.now(),
      libv: 'zepp-2.0.3', // v3 protocol identifier used by the Amazfit SDK.
    }
    const query = Object.entries(params)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&')
    busy = true
    let delay = retryMs
    let failure = new Error('Payment code unavailable')
    try {
      const response = await host().fetch({
        url: 'https://api.kiezelpay.com/api/v3/status?' + query,
        method: 'GET',
      })
      if (!owners.size || (pending && pending !== purchase)) return
      if (model !== requestedModel) {
        delay = 0
        return
      }
      if (
        response.status != null &&
        (response.status < 200 || response.status >= 300)
      ) {
        failure = new Error('Payment service returned HTTP ' + response.status)
        return
      }
      const data =
        typeof response.body === 'string'
          ? JSON.parse(response.body)
          : response.body
      if (typeof data?.status !== 'string' || !data.status) return
      const licensed = data.status === 'licensed'
      const trial = data.status === 'trial'
      if (
        pending &&
        !licensed &&
        (trial || !String(data.paymentCode ?? '').trim())
      ) return
      if (
        !licensed &&
        !trial &&
        !(
          typeof data.paymentCode === 'string' ||
          typeof data.paymentCode === 'number'
        )
      )
        return
      cache = {
        model,
        status: data.status,
        validUntil: licensed
          ? Date.now() + day * (Number(data.validityPeriodInDays) || 0)
          : 0,
        trialUntil: trial
          ? installed + 1000 * (Number(data.trialDurationInSeconds) || 0)
          : 0,
      }
      storage.setItem(key, JSON.stringify(cache))
      restore = false
      await send(STATUS, {
        status: data.status,
        paymentCode: licensed || trial ? '' : String(data.paymentCode),
      })
      failure = null
      if (licensed) {
        purchasing = false
        delay = null
      } else if (trial) {
        const remaining = cache.trialUntil - Date.now()
        delay = remaining > 0 ? remaining : retryMs
      } else if (Number(data.recheckTimeInSeconds) > 0) {
        delay = 1000 * Number(data.recheckTimeInSeconds)
      }
    } catch {
      // Network errors leave the last verified status intact.
    } finally {
      busy = false
      finishPurchase(pending, failure)
      if (owners.size && delay !== null) {
        const newPurchase = purchase && purchase !== pending
        schedule(newPurchase || (!manual && purchasing) ? 0 : delay)
      }
    }
  }
  function handle(req, reply) {
    if (req.scope !== key)
      return reply(new Error('kpay app ID or mode differs between hosts'))
    const waitForCode =
      req.method === PURCHASE && req.params?.waitForCode === true
    if (waitForCode && purchase)
      return reply(new Error('Already waiting for a payment code'))
    const value = req.params?.deviceModel
    if (
      req.method === MODEL ||
      (req.method === PURCHASE && value !== undefined)
    ) {
      if (!/^\d+$/.test(String(value)))
        return reply(new Error('Invalid kpay device model'))
      model = String(value)
      storage.setItem('KPAY_DEVICEMODEL', model)
    }
    if (req.method === PURCHASE) purchasing = true
    if (waitForCode) {
      const pending = { reply }
      purchase = pending
      pending.timer = setTimeout(() => {
        waiting = false
        finishPurchase(pending, new Error('Payment code timed out'))
      }, codeWaitMs)
    } else {
      reply(null, true)
    }
    if (req.method === PING) {
      if (waiting && !busy) {
        waiting = false
        clearTimeout(timer)
        void refresh()
      }
    } else {
      check()
    }
  }
  return {
    owners,
    key,
    trialEnabled: !!config.trialEnabled,
    start() {
      for (const method of [MODEL, PURCHASE, PING])
        releases.push(messaging.registerRequestMethod(method, handle))
      check()
    },
    stop() {
      clearTimeout(timer)
      finishPurchase(purchase, new Error('Payment service stopped'))
      for (const release of releases) release()
    },
  }
}

export function sidePlugin(_, options) {
  const key = storageKey(options)
  const config = {
    id: String(options.id),
    testMode: !!options.testMode,
    trialEnabled: !!options.trialEnabled,
  }
  let active
  return {
    onInit() {
      const messaging = this.messaging
      const shared = sessions.get(messaging)
      if (
        shared &&
        (shared.key !== key || shared.trialEnabled !== !!config.trialEnabled)
      )
        throw new Error('Conflicting kpay configurations on one connection')
      active = shared || session(messaging, config, key)
      active.owners.add(this)
      if (!shared) {
        sessions.set(messaging, active)
        active.start()
      }
    },
    onDestroy() {
      if (active && active.owners.delete(this) && !active.owners.size) {
        active.stop()
        sessions.delete(this.messaging)
      }
    },
  }
}
sidePlugin.pluginId = 'zml.kpay'
sidePlugin.requires = ['zml.messaging']
