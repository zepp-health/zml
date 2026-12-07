import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { Mock, TestContext } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import type { KPayFetchResponse, KPaySideConfig, KPaySideHost } from './side.ts'
import type { KPayAppHost } from './app.ts'

interface TestGlobals {
  __DEBUG__: boolean
  __$$R$$__?: (name: string) => unknown
  settings: { settingsStorage: ReturnType<typeof storage> }
  getApp: () => unknown
  messaging: { peerSocket: EventEmitter & { send(frame: unknown): void } }
}

interface InteractionMock {
  GESTURE_RIGHT: number
  onGesture: Mock<(opts: { callback: (event: number) => boolean }) => void>
  offGesture: Mock<() => void>
}

const globals = globalThis as unknown as TestGlobals

globals.__DEBUG__ = false
let interactionMock: InteractionMock | undefined
const native: Record<string, unknown> = {
  '@zos/utils': { log: { getLogger: () => console } },
}
globals.__$$R$$__ = (name: string) => native[name]
const { appPlugin } = await import('./app.ts')
const { getKPay, pagePlugin } = await import('./page.ts')
const { sidePlugin } = await import('./side.ts')
const { wrapperMessage } = await import('../common/message.ts')
const { MessageBuilder } = await import('../../shared/message.ts')
delete globals.__$$R$$__

function storage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key),
    setItem: (key: string, val: string) => {
      items.set(key, val)
    },
  }
}

type MockFetch = (opts: {
  url: string
  method: string
}) => Promise<KPayFetchResponse | undefined>

function fixture(
  t: TestContext,
  config: KPaySideConfig,
  fetch: MockFetch,
  phone = storage(),
) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 })
  const watch = storage()
  globals.settings = { settingsStorage: phone }
  const routes: string[] = [],
    texts: string[] = []
  native['@zos/storage'] = { localStorage: watch }
  native['@zos/device'] = {
    getDeviceInfo: () => ({ deviceSource: 123, width: 480, height: 480 }),
  }
  native['@zos/router'] = {
    push: ({ url }: { url: string }) => routes.push(url),
    back: () => routes.push('back'),
    exit: () => routes.push('exit'),
  }
  interactionMock = {
    GESTURE_RIGHT: 4,
    onGesture: t.mock.fn<(opts: { callback: (event: number) => boolean }) => void>(),
    offGesture: t.mock.fn<() => void>(),
  }
  native['@zos/interaction'] = interactionMock
  native['@zos/ui'] = {
    widget: {},
    align: {},
    text_style: {},
    prop: {},
    createWidget: () => ({
      setProperty(_: unknown, text: string) {
        texts.push(text)
      },
    }),
  }
  const socket = Object.assign(new EventEmitter(), {
    send(frame: unknown) {
      socket.emit('message', frame)
    },
  })
  globals.messaging = { peerSocket: socket }
  const rpc = wrapperMessage(new MessageBuilder())
  const device: KPayAppHost = {
    globalData: {},
    messaging: rpc,
    request: rpc.request.bind(rpc),
    error: assert.fail,
  }
  globals.getApp = () => ({ port2: 42, _options: device })
  rpc.start()
  const remote: KPaySideHost = {
    messaging: rpc,
    fetch,
    call: rpc.call.bind(rpc),
  }
  const app = appPlugin(device, { ...config, dialogPath: 'page/pay' })
  const side = sidePlugin(remote, config)
  side.onInit.call(remote)
  app.onCreate.call(device)
  t.after(() => {
    app.onDestroy.call(device)
    side.onDestroy.call(remote)
    rpc.stop()
  })
  return { device, remote, app, side, rpc, routes, texts, watch, phone }
}

test('purchase RPC, recovery code, poll, licensed cache and dialog teardown', async (t) => {
  const urls: URL[] = []
  const env = fixture(t, { id: 101 }, async ({ url }: { url: string }) => {
    urls.push(new URL(url))
    return {
      status: 200,
      body: JSON.stringify(
        urls.length === 1
          ? {
              status: 'unlicensed',
              paymentCode: '002345',
              recheckTimeInSeconds: 2,
            }
          : { status: 'licensed', validityPeriodInDays: 1 },
      ),
    }
  })
  env.rpc.onRequest((req, reply) => {
    const method =
      typeof req === 'object' && req !== null && 'method' in req
        ? (req as { method: unknown }).method
        : undefined
    reply(null, method)
  })
  await flush()
  assert.equal(
    await env.rpc.request({ method: 'business.echo' }),
    'business.echo',
  )
  const kpay = getKPay()
  assert.equal(kpay.isLicensed(), false)
  assert.equal(urls.length, 0)
  await kpay.startPurchase()
  await flush()
  assert.deepEqual(env.routes, ['page/pay'])
  const firstUrl = urls[0]
  assert.ok(firstUrl)
  assert.equal(
    firstUrl.origin + firstUrl.pathname,
    'https://api.kiezelpay.com/api/v3/status',
  )
  const params = firstUrl.searchParams
  assert.equal(params.get('appid'), '101')
  assert.equal(params.get('device'), '123')
  assert.equal(params.get('test'), 'false')
  assert.equal(params.get('skiptrial'), 'true')
  assert.equal(
    params.get('accounttoken'),
    env.phone.getItem('KPAY_ACCOUNTTOKEN'),
  )
  assert.equal(pagePlugin({}), undefined)
  const page = pagePlugin({ kpayDialog: true })
  assert.ok(page)
  page.onInit()
  page.build()
  assert.match(env.texts.at(-1)!, /002345/)
  t.mock.timers.tick(2000)
  await flush()
  assert.equal(kpay.isLicensed(), true)
  assert.equal(env.texts.at(-1), 'Payment complete')
  page.onDestroy()
  t.mock.timers.tick(2000)
  assert.deepEqual(env.routes, ['page/pay'])
  assert.equal(interactionMock?.offGesture.mock.callCount(), 1)
  await kpay.startPurchase()
  await flush()
  assert.equal(urls.length, 2)
  await assert.rejects(
    env.rpc.request({
      method: 'KPAY_START_PURCHASE',
      scope: 'zml.kpay.101.test',
    }),
    { message: 'kpay app ID or mode differs between hosts' },
  )
})

test('trial expiry retries a failed fetch and ignores a response after the last owner exits', async (t) => {
  let resolveLast: (val: KPayFetchResponse) => void = () => {}
  const urls: URL[] = []
  const config = { id: 9, trialEnabled: true, testMode: true }
  const env = fixture(t, config, ({ url }: { url: string }) => {
    urls.push(new URL(url))
    if (urls.length === 1)
      return Promise.resolve({
        body: { status: 'trial', trialDurationInSeconds: 35 },
      })
    if (urls.length === 2) return Promise.reject(new Error('offline'))
    return new Promise((resolve) => {
      resolveLast = resolve
    })
  })
  await flush()
  assert.equal(urls[0]?.searchParams.get('test'), 'true')
  assert.equal(urls[0]?.searchParams.get('skiptrial'), 'false')
  assert.equal(getKPay().isLicensed(), false)
  const second = { ...env.remote }
  const plugin = sidePlugin(second, config)
  plugin.onInit.call(second)
  env.side.onDestroy.call(env.remote)
  t.mock.timers.tick(35000)
  await flush()
  assert.equal(urls.length, 2)
  t.mock.timers.tick(30000)
  await flush()
  assert.equal(urls.length, 3)
  plugin.onDestroy.call(second)
  resolveLast({ body: { status: 'licensed', validityPeriodInDays: 30 } })
  await flush()
  assert.equal(getKPay().isLicensed(), false)
  assert.equal(env.phone.getItem('zml.kpay.9.live'), undefined)
  assert.equal(
    (JSON.parse(env.phone.getItem('zml.kpay.9.test') as string) as { status: string })
      .status,
    'trial',
  )
  t.mock.timers.tick(300000)
  await flush()
  assert.equal(urls.length, 3)
})

test('migrated purchases reuse the account token and await merchant confirmation', async (t) => {
  const phone = storage()
  phone.setItem('KPAY_ACCOUNTTOKEN', 'existing-token')
  phone.setItem('KPAY_ISLICENSED', 'true')
  let confirm: (val: KPayFetchResponse) => void = () => {}
  const env = fixture(
    t,
    { id: 101 },
    ({ url }: { url: string }) => {
      assert.equal(
        new URL(url).searchParams.get('accounttoken'),
        'existing-token',
      )
      return new Promise((resolve) => {
        confirm = resolve
      })
    },
    phone,
  )
  await flush()
  assert.equal(getKPay().isLicensed(), false)
  confirm({ body: { status: 'licensed', validityPeriodInDays: 7 } })
  await flush()
  assert.equal(getKPay().isLicensed(), true)
  await env.rpc.call({
    method: 'KPAY_STATUS',
    scope: 'zml.kpay.101.test',
    data: { status: 'unlicensed', paymentCode: 'TEST' },
  })
  assert.equal(getKPay().isLicensed(), true)
  assert.deepEqual(env.routes, [])
  const previous = getKPay()
  env.app.onDestroy.call(env.device)
  await assert.rejects(previous.startPurchase(), /destroyed/)
})

// Behavioral cases from kpay-amazfit 2.0.4 app/ and app-side/. Its npm package ships no tests.
test('a short trial rechecks at its server deadline, measured from installation', async (t) => {
  const phone = storage()
  phone.setItem('KPAY_INSTALLTIMESTAMP', String(1000000 - 4000))
  const replies = [
    { status: 'trial', trialDurationInSeconds: 5 },
    { status: 'unlicensed', paymentCode: 123456, recheckTimeInSeconds: 30 },
  ]
  const fetch = t.mock.fn(async () => ({ body: replies.shift() }))
  const env = fixture(t, { id: 1, trialEnabled: true }, fetch, phone)
  await flush()
  assert.equal(fetch.mock.callCount(), 1)
  assert.deepEqual(env.routes, [])
  t.mock.timers.tick(999)
  await flush()
  assert.equal(fetch.mock.callCount(), 1)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(fetch.mock.callCount(), 2)
  assert.deepEqual(env.routes, ['page/pay'])
})

test('a purchase during a trial bypasses its remaining time and requests skiptrial', async (t) => {
  const params: URLSearchParams[] = []
  const env = fixture(
    t,
    { id: 2, trialEnabled: true },
    async ({ url }: { url: string }) => {
      params.push(new URL(url).searchParams)
      return {
        body:
          params.length === 1
            ? { status: 'trial', trialDurationInSeconds: 3600 }
            : {
                status: 'unlicensed',
                paymentCode: '008801',
                recheckTimeInSeconds: 10,
              },
      }
    },
  )
  await flush()
  await getKPay().startPurchase()
  await flush()
  assert.deepEqual(
    params.map((p) => p.get('skiptrial')),
    ['false', 'true'],
  )
  assert.equal(env.watch.getItem('zml.kpay.2.live.code'), '008801')
  assert.deepEqual(env.routes, ['page/pay'])
})

test('an unanswered watch ping retries after 30 seconds and duplicate replies start only one fetch', async (t) => {
  const fetch = t.mock.fn(async () => ({
    body: { status: 'licensed', validityPeriodInDays: 1 },
  }))
  const env = fixture(t, { id: 3 }, fetch)
  await flush()
  const pings: Array<{ method?: string; scope?: string }> = []
  const send = env.remote.call
  env.remote.call = async (message: unknown) => {
    const msg = message as { method?: string; scope?: string }
    if (msg.method === 'KPAY_PING') {
      pings.push(msg)
      return
    }
    return send(message)
  }
  await getKPay().startPurchase()
  assert.equal(pings.length, 1)
  t.mock.timers.tick(29999)
  await flush()
  assert.equal(pings.length, 1)
  assert.equal(fetch.mock.callCount(), 0)
  t.mock.timers.tick(1)
  assert.equal(pings.length, 2)
  await Promise.all(
    pings.map((p) => env.rpc.request({ method: p.method, scope: p.scope })),
  )
  await flush()
  assert.equal(fetch.mock.callCount(), 1)
  assert.ok(getKPay().isLicensed())
  t.mock.timers.tick(60000)
  assert.equal(pings.length, 2)
})

test('an expired license is revalidated on the next check and a changed merchant status replaces it', async (t) => {
  const phone = storage()
  phone.setItem(
    'zml.kpay.4.live',
    JSON.stringify({ status: 'licensed', model: '123', validUntil: 1001000 }),
  )
  const fetch = t.mock.fn(async () => ({
    body: {
      status: 'unlicensed',
      paymentCode: '990011',
      recheckTimeInSeconds: 15,
    },
  }))
  const env = fixture(t, { id: 4 }, fetch, phone)
  await flush()
  assert.ok(getKPay().isLicensed())
  assert.equal(fetch.mock.callCount(), 0)
  t.mock.timers.tick(1001)
  await getKPay().startPurchase()
  await flush()
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(getKPay().isLicensed(), false)
  assert.deepEqual(env.routes, ['page/pay'])
})

test('an open purchase page updates the code, consumes unpaid back swipes and closes once when paid', async (t) => {
  const env = fixture(t, { id: 5 }, () => assert.fail('unexpected fetch'))
  await flush()
  const notify = (status: string, paymentCode: string | null) =>
    env.rpc.call({
      method: 'KPAY_STATUS',
      scope: 'zml.kpay.5.live',
      data: { status, paymentCode },
    })
  await notify('unlicensed', '000001')
  await notify('unlicensed', '000002')
  assert.deepEqual(env.routes, ['page/pay'])
  const page = pagePlugin({ kpayDialog: true })
  assert.ok(page)
  page.onInit()
  page.build()
  const callback =
    interactionMock?.onGesture.mock.calls[0]?.arguments[0]?.callback
  assert.ok(callback)
  assert.equal(callback(99), false)
  assert.equal(callback(4), true)
  assert.match(env.texts.at(-1)!, /000002/)
  await notify('unlicensed', '000003')
  assert.match(env.texts.at(-1)!, /000003/)
  await notify('licensed', null)
  assert.equal(callback(4), false)
  assert.equal(env.watch.getItem('zml.kpay.5.live.code'), '')
  t.mock.timers.tick(1999)
  assert.deepEqual(env.routes, ['page/pay', 'exit'])
  t.mock.timers.tick(1)
  assert.deepEqual(env.routes, ['page/pay', 'exit', 'back'])
  page.onDestroy()
  assert.equal(interactionMock?.offGesture.mock.callCount(), 1)
})

test('invalid merchant responses retry without granting a license', async (t) => {
  const responses: KPayFetchResponse[] = [
    { status: 503, body: { status: 'licensed' } },
    { body: 'invalid JSON' },
    { body: {} },
    { body: { status: 'licensed', validityPeriodInDays: 1 } },
  ]
  const fetch = t.mock.fn(async () => responses.shift())
  fixture(t, { id: 6 }, fetch)
  await flush()
  await getKPay().startPurchase()
  for (let attempt = 1; attempt <= 3; attempt++) {
    await flush()
    assert.equal(fetch.mock.callCount(), attempt)
    assert.equal(getKPay().isLicensed(), false)
    t.mock.timers.tick(30000)
  }
  await flush()
  assert.equal(fetch.mock.callCount(), 4)
  assert.equal(getKPay().isLicensed(), true)
})

test('a purchase waiting for the code reports merchant failure and can be retried', async (t) => {
  const responses: KPayFetchResponse[] = [
    { status: 503 },
    { body: { status: 'unlicensed', paymentCode: '002345' } },
  ]
  const fetch = t.mock.fn(async () => responses.shift())
  const env = fixture(t, { id: 7 }, fetch)
  await flush()
  const pay = getKPay()
  await assert.rejects(pay.startPurchase({ waitForCode: true }), {
    message: 'Payment service returned HTTP 503',
  })
  assert.deepEqual(env.routes, [])
  t.mock.timers.tick(30000)
  await flush()
  assert.equal(fetch.mock.callCount(), 1)
  await pay.startPurchase({ waitForCode: true })
  assert.deepEqual(env.routes, ['page/pay'])
  assert.equal(env.watch.getItem('zml.kpay.7.live.code'), '002345')
})

test('a timed-out purchase does not open the dialog when its response arrives late', async (t) => {
  let resolveStatus: (val: KPayFetchResponse) => void = () => {}
  const env = fixture(
    t,
    { id: 8 },
    () =>
      new Promise((resolve) => {
        resolveStatus = resolve
      }),
  )
  await flush()
  const result = assert.rejects(
    getKPay().startPurchase({ waitForCode: true }),
    { message: 'Payment code timed out' },
  )
  await flush()
  assert.equal(typeof resolveStatus, 'function')
  t.mock.timers.tick(20000)
  await result
  resolveStatus({ body: { status: 'unlicensed', paymentCode: '002345' } })
  await flush()
  assert.deepEqual(env.routes, [])
})
