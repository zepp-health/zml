import { merge } from '../common/merge.js'
import { pluginService, installLifecycle } from '../common/plugin-service.js'
import { loggerPlugin } from './logger/logger-plugin.js'

function BasePage({
  state = {},
  onInit,
  onResume,
  onPause,
  build,
  onDestroy,
  ...other
} = {}) {
  return installLifecycle(
    BasePage,
    { state, ...other, globalData: getApp()._options.globalData },
    'onInit',
    { onInit, onResume, build, onPause, onDestroy },
  )
}

merge(BasePage, pluginService)

BasePage.init()

BasePage.use(loggerPlugin)

export { BasePage, merge }
