export type PluginHost = Record<string, unknown>

export interface PluginMetadata {
  pluginId?: string | undefined
  requires?: readonly string[] | undefined
}

export type PluginFactoryFn = ((
  this: never,
  ...args: never[]
) => unknown) &
  PluginMetadata

export type PluginHandler = PluginFactoryFn | object

export interface PluginEntry {
  handler: PluginHandler
  args: unknown[]
  id: string | undefined
  requires: string[]
}

export interface MixinEntry {
  handler: PluginHost
}

export interface PluginServiceHost {
  plugins?: PluginEntry[] | undefined
  settings?: PluginHost | undefined
  pluginOrder?: PluginEntry[] | null | undefined
  init(): void
  set(setting: string, val?: unknown): unknown
  use<Args extends unknown[]>(
    plugin: ((this: never, instance: never, ...args: Args) => unknown) &
      PluginMetadata,
    ...args: Args
  ): this
  use(plugin: object | null | undefined, ...args: unknown[]): this
  handle(
    instance: PluginHost,
    sideService?: boolean,
    mixins?: MixinEntry[],
    order?: PluginEntry[],
  ): MixinEntry[]
}

export type LifecycleHook = (this: never, ...args: never[]) => unknown
export type LifecycleHooks = Record<string, LifecycleHook | undefined>

function isPluginHost(value: unknown): value is PluginHost {
  return typeof value === 'object' && value !== null
}

function loadOrder(plugins: PluginEntry[]): PluginEntry[] {
  if (plugins.every((plugin) => !plugin.requires.length)) return plugins.slice()
  const ids = new Set(plugins.map((plugin) => plugin.id))
  for (const { id, requires } of plugins) {
    for (const dependency of requires) {
      if (!ids.has(dependency)) {
        throw new Error(
          `ZML plugin "${id}" requires missing plugin "${dependency}"`,
        )
      }
    }
  }

  // Choose the earliest registered plugin whose prerequisites are ready.
  const pending = plugins.slice()
  const order: PluginEntry[] = []
  const ready = new Set<string>()
  while (pending.length) {
    const index = pending.findIndex((entry) =>
      entry.requires.every((id) => ready.has(id)),
    )
    if (index === -1) {
      const path: string[] = []
      const first = pending[0]
      let next = first?.requires.find((id) => !ready.has(id))
      while (next !== undefined && !path.includes(next)) {
        path.push(next)
        const target = pending.find((entry) => entry.id === next)
        next = target?.requires.find((id) => !ready.has(id))
      }
      const cycleStart = next !== undefined ? path.indexOf(next) : 0
      const cycle =
        next !== undefined ? path.slice(cycleStart).concat(next) : path
      throw new Error('ZML plugin dependency cycle: ' + cycle.join(' -> '))
    }
    const [entry] = pending.splice(index, 1)
    if (!entry) break
    order.push(entry)
    if (entry.id !== undefined) ready.add(entry.id)
  }
  return order
}

const pluginService: PluginServiceHost = {
  init(this: PluginServiceHost) {
    this.plugins = []
    this.settings = {}
    this.pluginOrder = null
  },
  set(this: PluginServiceHost, setting: string, val?: unknown) {
    if (arguments.length === 1) return this.settings?.[setting]
    if (this.settings) this.settings[setting] = val
    return undefined
  },
  use(
    this: PluginServiceHost,
    plugin: PluginHandler | null | undefined,
    ...args: unknown[]
  ) {
    const factory = typeof plugin === 'function'
    if (!plugin || (!factory && typeof plugin !== 'object')) return this
    if (
      this.plugins?.some(
        (entry) =>
          entry.handler === plugin &&
          entry.args.length === args.length &&
          entry.args.every((value, i) => value === args[i]),
      )
    )
      return this

    const meta = factory ? (plugin as PluginMetadata) : undefined
    const id = meta?.pluginId
    const requires = meta?.requires !== undefined ? meta.requires : []
    if (id !== undefined && (typeof id !== 'string' || !id.trim()))
      throw new TypeError('ZML pluginId must be a nonempty string')
    if (
      !Array.isArray(requires) ||
      requires.some((name) => typeof name !== 'string' || !name.trim()) ||
      (requires.length && !id)
    ) {
      throw new TypeError(
        'ZML requires must be an array of plugin IDs on a named factory',
      )
    }
    if (id && this.plugins?.some((entry) => entry.id === id))
      throw new Error(`Duplicate ZML plugin ID "${id}"`)
    this.plugins?.push({
      handler: plugin,
      args,
      id,
      requires: requires.slice(),
    })
    this.pluginOrder = null
    return this
  },
  handle(
    this: PluginServiceHost,
    instance: PluginHost,
    sideService = false,
    mixins: MixinEntry[] = [],
    order: PluginEntry[] = this.pluginOrder ||
      (this.pluginOrder = loadOrder(this.plugins ?? [])),
  ) {
    for (const entry of order) {
      let handler: unknown = entry.handler
      if (typeof handler === 'function') {
        try {
          handler = (
            handler as (
              this: PluginServiceHost,
              instance: PluginHost,
              ...args: unknown[]
            ) => unknown
          ).call(this, instance, ...entry.args)
        } catch (error) {
          if (entry.id) throw error
          console.error('Plugin execution error', error)
          continue
        }
      }
      if (!isPluginHost(handler)) continue
      mixins.push({ handler })
      const methods: Record<PropertyKey, unknown> = { ...handler }
      delete methods['onInit']
      delete methods['onPause']
      delete methods['build']
      delete methods['onResume']
      delete methods['onDestroy']
      delete methods['onCreate']
      if (sideService) delete methods['onRun']
      Object.assign(instance, methods)
    }
    return mixins
  },
}

export { pluginService }

interface LifecycleState {
  mixins: MixinEntry[]
  entered: number
  userStarted: boolean
}

function invokeFn(
  fn: unknown,
  receiver: PluginHost,
  args: unknown[],
): unknown {
  if (typeof fn === 'function') {
    return (fn as (this: PluginHost, ...a: unknown[]) => unknown).apply(
      receiver,
      args,
    )
  }
  return undefined
}

// Factories can acquire resources before onCreate/onInit runs.
export function installLifecycle<T extends object>(
  base: PluginServiceHost,
  options: T,
  startHook: string,
  hooks: LifecycleHooks,
): T {
  const targetOptions = options as PluginHost
  const states = new WeakMap<
    PluginHost,
    LifecycleState | 'destroying' | 'destroyed'
  >()
  const order: PluginEntry[] =
    base.pluginOrder || (base.pluginOrder = loadOrder(base.plugins ?? []))
  const start = hooks[startHook]

  function unwind(
    receiver: PluginHost,
    mixins: MixinEntry[],
    hook: string,
    args: unknown[],
    userHook: LifecycleHook | undefined,
    limit: number,
  ) {
    let failed = false
    let firstError: unknown
    function invoke(fn: unknown) {
      try {
        invokeFn(fn, receiver, args)
      } catch (error) {
        if (failed) console.error('Plugin cleanup failed', error)
        else firstError = error
        failed = true
      }
    }
    const state = states.get(receiver)
    invoke(userHook)
    for (let i = mixins.length - 1; i >= 0; i--) {
      if (hook === 'onPause' && states.get(receiver) !== state) break
      const entry = mixins[i]
      if (!entry) continue
      const { handler } = entry
      if (i < limit || !handler[startHook]) invoke(handler[hook])
    }
    if (failed) throw firstError
  }

  function install(receiver: PluginHost): MixinEntry[] {
    const mixins: MixinEntry[] = []
    try {
      // Zepp proxies read methods and fields from their options before the receiver.
      const target =
        receiver['_options'] === targetOptions ? targetOptions : receiver
      base.handle(target, 'onRun' in hooks, mixins, order)
    } catch (error) {
      try {
        unwind(receiver, mixins, 'onDestroy', [], undefined, 0)
      } catch (cleanupError) {
        console.error('Cleanup after failed plugin installation', cleanupError)
      }
      throw error
    }
    return mixins
  }

  let prepared: MixinEntry[] | undefined
  function takeMixins(receiver: PluginHost): MixinEntry[] {
    const mixins = prepared || install(receiver)
    prepared = undefined
    return mixins
  }

  function destroy(receiver: PluginHost, args: unknown[]) {
    const state = states.get(receiver)
    if (state === 'destroying' || state === 'destroyed') return
    states.set(receiver, 'destroying')
    try {
      unwind(
        receiver,
        (typeof state === 'object' && state.mixins) || takeMixins(receiver),
        'onDestroy',
        args,
        !state || state.userStarted ? hooks['onDestroy'] : undefined,
        (typeof state === 'object' && state.entered) || 0,
      )
    } finally {
      states.set(receiver, 'destroyed')
    }
  }

  targetOptions[startHook] = function (this: PluginHost, ...args: unknown[]) {
    const previous = states.get(this)
    if (previous && previous !== 'destroyed') return
    const mixins = takeMixins(this)
    const state: LifecycleState = { mixins, entered: 0, userStarted: false }
    states.set(this, state)
    try {
      while (state.entered < mixins.length && states.get(this) === state) {
        const entry = mixins[state.entered++]
        if (entry) invokeFn(entry.handler[startHook], this, args)
      }
      if (states.get(this) === state) {
        state.userStarted = true
        invokeFn(start, this, args)
      }
    } catch (error) {
      if (states.get(this) === state) {
        try {
          destroy(this, [])
        } catch (cleanupError) {
          console.error('Cleanup after failed initialization', cleanupError)
        }
      }
      throw error
    }
  }
  targetOptions['onDestroy'] = function (this: PluginHost, ...args: unknown[]) {
    destroy(this, args)
  }

  for (const hook of Object.keys(hooks)) {
    if (hook === startHook || hook === 'onDestroy') continue
    targetOptions[hook] = function (this: PluginHost, ...args: unknown[]) {
      const state = states.get(this)
      if (state === 'destroyed' || state === 'destroying') return
      const mixins =
        (typeof state === 'object' && state.mixins) || prepared || []
      if (hook === 'onPause') {
        unwind(this, mixins, hook, args, hooks[hook], mixins.length)
        return
      }
      for (const { handler } of mixins) {
        if (states.get(this) !== state) return
        invokeFn(handler[hook], this, args)
      }
      if (states.get(this) === state) invokeFn(hooks[hook], this, args)
    }
  }
  prepared = install(targetOptions)
  return options
}
