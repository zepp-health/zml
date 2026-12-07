import { AppGlobalThis, MGR } from '../../common/global.ts'

export interface AppModuleHost {
  $m?: Record<string, unknown>
}

export function appPlugin(opt: AppModuleHost) {
  const global = new AppGlobalThis()
  const modules = global.setValue(MGR, {})
  opt.$m = opt.$m || {}
  return {
    onDestroy() {
      if (global.getValue(MGR) === modules) global.deleteKey(MGR)
    },
  }
}

appPlugin.pluginId = 'zml.global'
