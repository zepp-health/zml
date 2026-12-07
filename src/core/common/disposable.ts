import * as IDisposableFun from './idisposable.ts'

export interface DisposableInstance {
  readonly disposed: boolean
  registerForDispose(...disposables: unknown[]): void
  unregisterForDispose(resource: unknown): void
  checkIfDisposed(): void
  [IDisposableFun.dispose](): void
  dispose?: (() => unknown) | undefined
}

export type DisposableConstructor<T extends new (...args: never[]) => object> =
  new (...args: ConstructorParameters<T>) => InstanceType<T> &
    DisposableInstance

class Disposable implements DisposableInstance {
  private _disposables?: Set<unknown> | undefined
  private _disposed: boolean

  constructor() {
    this._disposables = undefined
    this._disposed = false
  }

  get disposed(): boolean {
    return Boolean(this._disposed)
  }

  registerForDispose(...disposables: unknown[]): void {
    if (this.disposed) {
      IDisposableFun.safeDisposeAll(disposables)
      return
    }
    for (const disposable of disposables) {
      if (!this._disposables) {
        this._disposables = new Set([disposable])
      } else {
        this._disposables.add(disposable)
      }
    }
  }

  unregisterForDispose(resource: unknown): void {
    this._disposables?.delete(resource)
  }

  checkIfDisposed(): void {
    IDisposableFun.checkDisposed(this)
  }

  [IDisposableFun.dispose](): void {
    if (!this._disposed) {
      this._disposed = true

      IDisposableFun.safeDisposeAll(this._disposables)
      delete this._disposables

      this.dispose && this.dispose()
    }
  }

  dispose?: (() => unknown) | undefined
}

export function IDisposable<T extends new (...args: never[]) => object>(
  ctor: T,
): DisposableConstructor<T> {
  function CustomDisposable(this: object, ...args: unknown[]): object {
    return Reflect.construct(ctor, args, new.target)
  }
  Object.setPrototypeOf(CustomDisposable.prototype, ctor.prototype)
  Object.setPrototypeOf(CustomDisposable, ctor)
  for (const key of Reflect.ownKeys(Disposable.prototype)) {
    if (key === 'constructor') continue
    const desc = Reflect.getOwnPropertyDescriptor(Disposable.prototype, key)
    if (desc) {
      Reflect.defineProperty(CustomDisposable.prototype, key, { ...desc })
    }
  }
  return CustomDisposable as unknown as DisposableConstructor<T>
}
