import { AppGlobalThis, MGR } from '../../common/global.js'

export function appPlugin(opt) {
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
