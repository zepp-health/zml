import { ModuleGlobalThis, getModuleId } from '../../common/global.ts'
import {
  IDisposable,
  Disposable,
  getAppDisposer,
  getModuleDisposer,
} from './index.ts'

class ZeppOSDisposeObj {
  name: string

  constructor(id: unknown) {
    this.name = 'ModuleDispose_' + id
    console.log(this.name, 'create')
  }

  dispose() {
    console.log(this.name, 'dispose')
  }
}

interface DisposablePageHost {
  [Disposable.dispose]?: unknown
}

export function pagePlugin(opt: DisposablePageHost) {
  const _g = new ModuleGlobalThis()
  const DisposeClass = IDisposable(ZeppOSDisposeObj)

  const disposer = (opt[Disposable.dispose] = new DisposeClass(getModuleId()))
  _g.setValue(Disposable.dispose, disposer)

  const parent = getAppDisposer()
  const release = Disposable.create(() => {
    Disposable.safeDispose(disposer)
    if (_g.getValue(Disposable.dispose) === disposer)
      _g.deleteKey(Disposable.dispose)
  })
  // Older App bundles provide page-local disposal only.
  if (parent?.unregisterForDispose) parent.registerForDispose?.(release)
  return {
    onDestroy() {
      parent?.unregisterForDispose?.(release)
      Disposable.safeDispose(release)
    },
  }
}

export { Disposable, getModuleDisposer }

export const API_LEVEL = __API_LEVEL__

pagePlugin.pluginId = 'zml.disposable'
pagePlugin.requires = ['zml.global']
