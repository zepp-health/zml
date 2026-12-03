export function getAppGlobalModules(...args) {
  const modules = typeof getApp === 'function' ? getApp()?.$m : undefined
  return args.map((name) => {
    if (modules?.[name] == null)
      throw new Error(
        `Missing ZML App module "${name}". Register its App plugin before using the consumer.`,
      )
    return modules[name]
  })
}

export function getGlobalData() {
  return getApp()._options.globalData
}

export function requireAppGlobalData(key) {
  const value =
    typeof getApp === 'function'
      ? getApp()?._options?.globalData?.[key]
      : undefined
  if (value == null)
    throw new Error(
      `Missing App globalData.${key}. Initialize its App plugin before Page.onInit.`,
    )
  return value
}
