import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventBus } from './event.ts'

test('one-shot callbacks can be removed by identity and do not skip the following listener', () => {
  const bus = new EventBus()
  const calls: string[] = []
  const unused = () => calls.push('removed')
  bus.once('event', unused)
  bus.off('event', unused)
  bus.once('event', () => calls.push('once'))
  bus.on('event', () => calls.push('regular'))
  bus.emit('event')
  bus.emit('event')
  assert.deepEqual(calls, ['once', 'regular', 'regular'])
})
