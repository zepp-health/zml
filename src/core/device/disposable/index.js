import { AppGlobalThis, ModuleGlobalThis } from '../../common/global.js'
import {
  create,
  dispose,
  safeDispose,
  safeDisposeAll,
} from '../../common/idisposable.js'
import { getAppGlobalModules } from '../utils.js'

// Keep the error API usable for resources that outlive App teardown.
let errors
function errorApi() {
  const current = typeof getApp === 'function' && getApp()?.$m?.Dispose
  if (current) errors = current.Disposable
  return errors ?? getAppGlobalModules('Dispose')[0].Disposable
}

export function getAppDisposer() {
  return new AppGlobalThis().getValue(dispose)
}

export function getModuleDisposer() {
  return new ModuleGlobalThis().getValue(dispose)
}

export function IDisposable(ctor) {
  const [provider] = getAppGlobalModules('Dispose')
  errors = provider.Disposable
  return provider.IDisposable(ctor)
}

export const Disposable = {
  create,
  dispose,
  safeDispose,
  safeDisposeAll,
  // The error constructor belongs to the App bundle, including across JS contexts.
  get DisposedError() {
    return errorApi().DisposedError
  },
  checkDisposed(instance) {
    return errorApi().checkDisposed(instance)
  },
}
