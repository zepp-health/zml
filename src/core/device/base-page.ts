import { merge } from '../common/merge.ts'
import { pluginService, installLifecycle } from '../common/plugin-service.ts'
import type {
  LifecycleHook,
  PluginHost,
  PluginServiceHost,
} from '../common/plugin-service.ts'
import { loggerPlugin } from './logger/logger-plugin.ts'

type PageOptions = PluginHost & {
  state?: PluginHost
  onInit?: LifecycleHook
  onResume?: LifecycleHook
  onPause?: LifecycleHook
  build?: LifecycleHook
  onDestroy?: LifecycleHook
}
export type ServicePage = ((options?: PageOptions) => PluginHost) &
  PluginServiceHost

function createBasePage({
  state = {},
  onInit,
  onResume,
  onPause,
  build,
  onDestroy,
  ...other
}: PageOptions = {}): PluginHost {
  return installLifecycle(
    BasePage,
    { state, ...other, globalData: getApp()?._options?.globalData },
    'onInit',
    { onInit, onResume, build, onPause, onDestroy },
  )
}

const BasePage: ServicePage = merge(createBasePage, pluginService)

BasePage.init()
BasePage.use(loggerPlugin)

export { BasePage, merge }
