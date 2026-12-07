export const MGR = '_$mgr$_'

type GlobalBag = Record<string, unknown> | undefined

class GlobalThis {
  private readonly global: GlobalBag

  constructor(global: GlobalBag) {
    this.global = global
  }

  getValue(key: string): unknown {
    return this.global?.[key]
  }

  setValue(key: string, value: unknown): unknown {
    if (!this.global) throw new Error('Global scope is not available')
    return (this.global[key] = value)
  }

  deleteKey(key: string): void {
    if (this.global) delete this.global[key]
  }
}
export class AppGlobalThis extends GlobalThis {
  constructor() {
    super(__$$app$$__.__globals__.__scopedGlobals__)
  }
}

export class ModuleGlobalThis extends GlobalThis {
  constructor() {
    super(__$$app$$__.__globals__.__scopedGlobals__[MGR]?.[__$$module$$__.id])
  }
}

export function getModuleId(): string {
  return __$$module$$__.id
}

export function getAppId(): string {
  return __$$app$$__.pid
}
