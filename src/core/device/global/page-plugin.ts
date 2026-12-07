import { AppGlobalThis, MGR, getModuleId } from '../../common/global.ts'

export function pagePlugin() {
  const modules = new AppGlobalThis().getValue(MGR)
  if (!modules)
    throw new Error(
      'Missing App module scope. Register the zml.global App plugin before creating the page.',
    )
  const id = getModuleId()
  const scopeBag = modules as Record<string, unknown>
  const scope = (scopeBag[id] = {})
  return {
    onDestroy() {
      if (scopeBag[id] === scope) delete scopeBag[id]
    },
  }
}

pagePlugin.pluginId = 'zml.global'
