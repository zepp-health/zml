import assert from 'node:assert/strict'
import { test } from 'node:test'

test('only progressing sessions extend their fragment timeout and disconnect cancels the timer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  ;(globalThis as typeof globalThis & { __DEBUG__: boolean }).__DEBUG__ = false
  const { MessageBuilder, MessagePayloadOpCode, MessagePayloadType } =
    await import('./message.ts')
  const builder = new MessageBuilder({ ble: null })
  const fragment = (seqId: number) =>
    builder.buildPayload({
      traceId: 1,
      spanId: 2,
      seqId,
      totalLength: 3,
      type: MessagePayloadType.Notify,
      opCode: MessagePayloadOpCode.Continued,
      contentType: 1,
      dataType: 0,
      payload: Buffer.from('a'),
    })
  builder.onMessage(fragment(0))
  t.mock.timers.tick(59000)
  builder.onMessage(fragment(1))
  t.mock.timers.tick(59000)
  assert.equal(builder.sessionMgr.sessions.size, 1)
  builder.onMessage(fragment(1))
  t.mock.timers.tick(1000)
  assert.equal(builder.sessionMgr.sessions.size, 0)
  builder.onMessage(fragment(0))
  builder.resetConnection()
  t.mock.timers.tick(60000)
  assert.equal(builder.sessionMgr.sessions.size, 0)
})
