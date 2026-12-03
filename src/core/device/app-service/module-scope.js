import { parse } from '../../common/qs.js'
import { getModuleId } from '../../common/global.js'
import { getAppGlobalModules } from '../utils.js'

export function moduleService(kind) {
  function current(app = getAppGlobalModules('BgService')[0]) {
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
  const BgService = new Proxy(
    {},
    {
      get(_, key) {
        const manager = current()
        const value = manager[key]
        return typeof value === 'function' ? value.bind(manager) : value
      },
      set(_, key, value) {
        current()[key] = value
        return true
      },
    },
  )

  function plugin(_, file) {
    const [app] = getAppGlobalModules('BgService')
    if (kind === 'service') {
      let manager
      return {
        onInit(params) {
          manager = app.createPage('service:' + getModuleId())
          const launch =
            !file && typeof params === 'string' ? parse(params) : undefined
          manager._serviceUrl =
            file ||
            (launch?._s === 'm' &&
              typeof launch._u === 'string' &&
              launch._u) ||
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
