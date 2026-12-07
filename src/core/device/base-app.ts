import { merge } from '../common/merge.ts'
import { pluginService, installLifecycle } from '../common/plugin-service.ts'
import type {
  LifecycleHook,
  PluginHost,
  PluginServiceHost,
} from '../common/plugin-service.ts'
import { loggerPlugin } from './logger/logger-plugin.ts'

type AppOptions = PluginHost & {
  globalData?: PluginHost
  onCreate?: LifecycleHook
  onDestroy?: LifecycleHook
}
export type ServiceApp = ((options?: AppOptions) => PluginHost) &
  PluginServiceHost

function createBaseApp({
  globalData = {},
  onCreate,
  onDestroy,
  ...other
}: AppOptions = {}): PluginHost {
  return installLifecycle(BaseApp, { globalData, ...other }, 'onCreate', {
    onCreate,
    onDestroy,
  })
}

const BaseApp: ServiceApp = merge(createBaseApp, pluginService)

BaseApp.init()
BaseApp.use(loggerPlugin)

export { BaseApp, merge }
