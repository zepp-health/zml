import { AppGlobalThis, MGR, getModuleId } from '../../common/global.js'

export function pagePlugin() {
  const modules = new AppGlobalThis().getValue(MGR)
  if (!modules)
    throw new Error(
      'Missing App module scope. Register the zml.global App plugin before creating the page.',
    )
  const id = getModuleId()
  const scope = (modules[id] = {})
  return {
    onDestroy() {
      if (modules[id] === scope) delete modules[id]
    },
  }
}

pagePlugin.pluginId = 'zml.global'
