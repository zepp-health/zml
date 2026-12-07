import { parse } from '../../common/qs.ts'
import { getModuleId } from '../../common/global.ts'
import { getAppGlobalModules } from '../utils.ts'
import type { BgServiceMgr } from './BgService.ts'

type ServiceHooks = {
  onInit(params?: unknown): void
  onDestroy(): void
}
type PageHooks = { onDestroy(): void }
type ModuleKind = 'service' | 'page'

type ModuleServicePlugin<TKind extends ModuleKind> = ((
  opts?: Record<string, unknown>,
  file?: string,
) => TKind extends 'service' ? ServiceHooks : PageHooks) & {
  pluginId: string
}

export function moduleService<TKind extends ModuleKind>(kind: TKind): {
  BgService: BgServiceMgr
  plugin: ModuleServicePlugin<TKind>
} {
  return moduleServiceImpl(kind) as {
    BgService: BgServiceMgr
    plugin: ModuleServicePlugin<TKind>
  }
}

function moduleServiceImpl(kind: ModuleKind): {
  BgService: BgServiceMgr
  plugin: ((
    opts?: Record<string, unknown>,
    file?: string,
  ) => ServiceHooks | PageHooks) & {
    pluginId: string
  }
} {
  function current(
    app: BgServiceMgr = getAppGlobalModules('BgService')[0] as BgServiceMgr,
  ): BgServiceMgr {
    const key = kind + ':' + getModuleId()
    if (kind === 'page') return app.createPage(key)
    const manager = app._pages.get(key)
    if (!manager)
      throw new Error('BgService requires an initialized AppService')
    if (!manager._serviceUrl)
      throw new Error(
        'Missing AppService file. Pass its registered file to BasePage.use(appServicePlugin, file).',
      )
    return manager
  }

  // Page scripts can call BgService.instance() before constructing BasePage.
  const BgService = new Proxy({} as BgServiceMgr, {
    get(_, key: string | symbol) {
      const manager = current()
      const value = Reflect.get(manager, key, manager) as unknown
      return typeof value === 'function' ? value.bind(manager) : value
    },
    set(_, key: string | symbol, value: unknown) {
      return Reflect.set(current(), key, value)
    },
  })

  function plugin(_?: Record<string, unknown>, file?: string) {
    const [app] = getAppGlobalModules('BgService') as [BgServiceMgr]
    if (kind === 'service') {
      let manager: BgServiceMgr | undefined
      return {
        onInit(params?: unknown) {
          manager = app.createPage('service:' + getModuleId())
          const launch =
            !file && typeof params === 'string'
              ? (parse(params) as Record<string, unknown>)
              : undefined
          const launchSource = launch?.['_s']
          const launchUrl = launch?.['_u']
          manager._serviceUrl =
            file ||
            (launchSource === 'm' &&
              typeof launchUrl === 'string' &&
              launchUrl) ||
            null
        },
        onDestroy() {
          if (manager) app.releasePage(manager)
        },
      }
    }
    const manager = current(app)
    return {
      onDestroy() {
        app.releasePage(manager)
      },
    }
  }
  plugin.pluginId = 'zml.bg-service'
  return { BgService, plugin }
}
