interface ZmlAppGlobal {
  $m?: Record<string, unknown>
  _options?: {
    globalData?: Record<string, unknown>
  }
}

function currentApp(): ZmlAppGlobal | undefined {
  return typeof getApp === 'function'
    ? (getApp() as ZmlAppGlobal | undefined)
    : undefined
}

export function getAppGlobalModules(...args: string[]): unknown[] {
  const modules = currentApp()?.$m
  return args.map((name) => {
    if (modules?.[name] == null)
      throw new Error(
        `Missing ZML App module "${name}". Register its App plugin before using the consumer.`,
      )
    return modules[name]
  })
}

export function getGlobalData(): Record<string, unknown> | undefined {
  return (getApp() as ZmlAppGlobal)._options?.globalData
}

export function requireAppGlobalData<T = unknown>(key: string): T {
  const value = currentApp()?._options?.globalData?.[key]
  if (value == null)
    throw new Error(
      `Missing App globalData.${key}. Initialize its App plugin before Page.onInit.`,
    )
  return value as T
}
