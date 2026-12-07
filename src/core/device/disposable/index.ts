import { AppGlobalThis, ModuleGlobalThis } from '../../common/global.ts'
import type {
  DisposableConstructor,
  DisposableInstance,
} from '../../common/disposable.ts'
import {
  create,
  dispose,
  safeDispose,
  safeDisposeAll,
} from '../../common/idisposable.ts'
import { getAppGlobalModules } from '../utils.ts'

export type { DisposableConstructor, DisposableInstance }

type Constructor = new (...args: never[]) => object

interface DisposableErrorApi {
  DisposedError: new (message?: string) => Error
  checkDisposed(instance: { disposed?: boolean }): void
}

interface DisposableProvider {
  Disposable: DisposableErrorApi
  IDisposable: <T extends Constructor>(ctor: T) => DisposableConstructor<T>
}

interface AppWithDispose {
  $m?: {
    Dispose?: DisposableProvider
  }
}

// Keep the error API usable for resources that outlive App teardown.
let errors: DisposableErrorApi | undefined
function errorApi(): DisposableErrorApi {
  const current =
    typeof getApp === 'function'
      ? (getApp() as AppWithDispose | undefined)?.$m?.Dispose
      : undefined
  if (current) errors = current.Disposable
  return (
    errors ??
    (getAppGlobalModules('Dispose')[0] as DisposableProvider).Disposable
  )
}

export function getAppDisposer(): DisposableInstance | undefined {
  return new AppGlobalThis().getValue(dispose) as DisposableInstance | undefined
}

export function getModuleDisposer(): DisposableInstance | undefined {
  return new ModuleGlobalThis().getValue(dispose) as
    | DisposableInstance
    | undefined
}

export function IDisposable<T extends Constructor>(
  ctor: T,
): DisposableConstructor<T> {
  const [provider] = getAppGlobalModules('Dispose') as [DisposableProvider]
  errors = provider.Disposable
  return provider.IDisposable(ctor)
}

export const Disposable = {
  create,
  dispose: dispose as typeof dispose,
  safeDispose,
  safeDisposeAll,
  // The error constructor belongs to the App bundle, including across JS contexts.
  get DisposedError(): new (message?: string) => Error {
    return errorApi().DisposedError
  },
  checkDisposed(instance: { disposed?: boolean }): void {
    return errorApi().checkDisposed(instance)
  },
}
