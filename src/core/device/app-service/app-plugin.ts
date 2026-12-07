import { BgServiceMgr } from './BgService.ts'

interface BgServiceAppHost {
  $m?: {
    BgService?: BgServiceMgr
    [key: string]: unknown
  }
}

export function appPlugin(opt: BgServiceAppHost) {
  const modules = (opt.$m = opt.$m || {})
  const manager = (modules.BgService = new BgServiceMgr())

  return {
    onDestroy() {
      try {
        manager.disposeApp()
      } finally {
        if (opt.$m?.BgService === manager) delete opt.$m.BgService
      }
    },
  }
}

export const API_LEVEL = __API_LEVEL__

appPlugin.pluginId = 'zml.bg-service'
