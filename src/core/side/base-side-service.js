import { merge } from '../common/merge.js'
import { pluginService, installLifecycle } from '../common/plugin-service.js'
import { loggerPlugin } from './logger/logger-plugin.js'
import { settingsPlugin } from './settings/settings-plugin.js'

function BaseSideService({
  state = {},
  onInit,
  onRun,
  onDestroy,
  ...other
} = {}) {
  return installLifecycle(BaseSideService, { state, ...other }, 'onInit', {
    onInit,
    onRun,
    onDestroy,
  })
}

merge(BaseSideService, pluginService)

BaseSideService.init()

BaseSideService.use(loggerPlugin)
BaseSideService.use(settingsPlugin)

export { BaseSideService, merge }
