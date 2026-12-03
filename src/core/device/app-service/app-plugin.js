import { BgServiceMgr } from './BgService.js'

export function appPlugin(opt) {
  opt.$m = opt.$m || {}
  const manager = (opt.$m.BgService = new BgServiceMgr())

  return {
    onDestroy() {
      try {
        manager.disposeApp()
      } finally {
        if (opt.$m.BgService === manager) delete opt.$m.BgService
      }
    },
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.bg-service'
