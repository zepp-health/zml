import { merge } from '../common/merge.js'
import { pluginService, installLifecycle } from '../common/plugin-service.js'
import { loggerPlugin } from './logger/logger-plugin.js'

function BaseApp({ globalData = {}, onCreate, onDestroy, ...other } = {}) {
  return installLifecycle(BaseApp, { globalData, ...other }, 'onCreate', {
    onCreate,
    onDestroy,
  })
}

merge(BaseApp, pluginService)
BaseApp.init()

BaseApp.use(loggerPlugin)

export { BaseApp, merge }
