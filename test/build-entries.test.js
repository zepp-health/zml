import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { rolldown } from 'rolldown'
import { createInputOptions } from '../scripts/build.mjs'
import { targets } from '../scripts/targets.mjs'

test('each versioned entry builds with its own API level and runtime dependencies', async () => {
  for (const target of targets) {
    const path = target.output
    const level = path.match(/^dist\/([123]\.0)\//)?.[1]
    if (!level) continue
    const bundle = await rolldown(createInputOptions(target, { prod: false }))
    try {
      const {
        output: [chunk],
      } = await bundle.generate({ format: 'cjs' })
      assert.doesNotMatch(chunk.code, /\b__(?:API_LEVEL|DEBUG)__\b/, path)
      const side = path.endsWith('/side.js')
      const legacyPage = level !== '3.0' && path.endsWith('/page.js')
      const legacy1App = level === '1.0' && path.endsWith('/app.js')
      const sandbox = {
        exports: {},
        Buffer,
        setTimeout,
        clearTimeout,
        getApp: () => undefined,
        Logger: { getLogger: () => console },
        ...(side
          ? { messaging: {} }
          : {
              __$$R$$__: (key) =>
                key === '@zos/utils'
                  ? {
                      log: { getLogger: () => console },
                      EventBus: class {},
                      qs: {},
                    }
                  : {},
            }),
      }
      if (legacyPage) sandbox.Promise = undefined
      if ((legacyPage && level === '1.0') || legacy1App) {
        delete sandbox.__$$R$$__
        Object.assign(sandbox, {
          hmApp: {},
          hmBle: {},
          hmSetting: {},
          hmUI: {},
          px() {},
          setTimeout: undefined,
          clearTimeout: undefined,
          timer: { createTimer() {}, stopTimer() {} },
        })
      }
      if (legacy1App) {
        sandbox.Buffer = undefined
        sandbox.DeviceRuntimeCore = {
          Buffer,
          HmLogger: { getLogger: () => console },
        }
      }
      runInNewContext(chunk.code, sandbox, { filename: path })
      if ('API_LEVEL' in sandbox.exports)
        assert.equal(sandbox.exports.API_LEVEL, level, path)
      if (legacyPage) assert.equal(typeof sandbox.Promise, 'function', path)
      if (legacy1App) assert.equal(sandbox.Buffer, Buffer, path)
    } finally {
      await bundle.close()
    }
  }
})
