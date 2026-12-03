function loadOrder(plugins) {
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
  const order = []
  const ready = new Set()
  while (pending.length) {
    const index = pending.findIndex((entry) =>
      entry.requires.every((id) => ready.has(id)),
    )
    if (index === -1) {
      const path = []
      let next = pending[0].requires.find((id) => !ready.has(id))
      while (!path.includes(next)) {
        path.push(next)
        next = pending
          .find((entry) => entry.id === next)
          .requires.find((id) => !ready.has(id))
      }
      throw new Error(
        'ZML plugin dependency cycle: ' +
          path.slice(path.indexOf(next)).concat(next).join(' -> '),
      )
    }
    const [entry] = pending.splice(index, 1)
    order.push(entry)
    ready.add(entry.id)
  }
  return order
}

const pluginService = {
  init() {
    this.plugins = []
    this.settings = {}
    this.pluginOrder = null
  },
  set(setting, val) {
    if (arguments.length === 1) return this.settings[setting]
    this.settings[setting] = val
  },
  use(plugin, ...args) {
    const factory = typeof plugin === 'function'
    if (!plugin || (!factory && typeof plugin !== 'object')) return this
    if (
      this.plugins.some(
        (entry) =>
          entry.handler === plugin &&
          entry.args.length === args.length &&
          entry.args.every((value, i) => value === args[i]),
      )
    )
      return this

    const id = factory ? plugin.pluginId : undefined
    const requires =
      factory && plugin.requires !== undefined ? plugin.requires : []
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
    if (id && this.plugins.some((entry) => entry.id === id))
      throw new Error(`Duplicate ZML plugin ID "${id}"`)
    this.plugins.push({ handler: plugin, args, id, requires: requires.slice() })
    this.pluginOrder = null
    return this
  },
  handle(
    instance,
    sideService = false,
    mixins = [],
    order = this.pluginOrder || (this.pluginOrder = loadOrder(this.plugins)),
  ) {
    for (const entry of order) {
      let handler = entry.handler
      if (typeof handler === 'function') {
        try {
          handler = handler.call(this, instance, ...entry.args)
        } catch (error) {
          if (entry.id) throw error
          console.error('Plugin execution error', error)
          continue
        }
      }
      if (!handler || typeof handler !== 'object') continue
      mixins.push({ handler })
      const {
        onInit,
        onPause,
        build,
        onResume,
        onDestroy,
        onCreate,
        ...methods
      } = handler
      if (sideService) delete methods.onRun
      Object.assign(instance, methods)
    }
    return mixins
  },
}

export { pluginService }

// Factories can acquire resources before onCreate/onInit runs.
export function installLifecycle(base, options, startHook, hooks) {
  const states = new WeakMap()
  const order = base.pluginOrder || (base.pluginOrder = loadOrder(base.plugins))
  const start = hooks[startHook]

  function unwind(receiver, mixins, hook, args, userHook, limit) {
    let failed = false
    let firstError
    function invoke(fn) {
      try {
        fn?.apply(receiver, args)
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
      const { handler } = mixins[i]
      if (i < limit || !handler[startHook]) invoke(handler[hook])
    }
    if (failed) throw firstError
  }

  function install(receiver) {
    const mixins = []
    try {
      // Zepp proxies read methods and fields from their options before the receiver.
      const target = receiver._options === options ? options : receiver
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

  let prepared
  function takeMixins(receiver) {
    const mixins = prepared || install(receiver)
    prepared = null
    return mixins
  }

  function destroy(receiver, args) {
    const state = states.get(receiver)
    if (state === 'destroying' || state === 'destroyed') return
    states.set(receiver, 'destroying')
    try {
      unwind(
        receiver,
        state?.mixins ?? takeMixins(receiver),
        'onDestroy',
        args,
        !state || state.userStarted ? hooks.onDestroy : undefined,
        state?.entered ?? 0,
      )
    } finally {
      states.set(receiver, 'destroyed')
    }
  }

  options[startHook] = function (...args) {
    const previous = states.get(this)
    if (previous && previous !== 'destroyed') return
    const mixins = takeMixins(this)
    const state = { mixins, entered: 0, userStarted: false }
    states.set(this, state)
    try {
      while (state.entered < mixins.length && states.get(this) === state) {
        mixins[state.entered++].handler[startHook]?.apply(this, args)
      }
      if (states.get(this) === state) {
        state.userStarted = true
        start?.apply(this, args)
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
  options.onDestroy = function (...args) {
    destroy(this, args)
  }

  for (const hook of Object.keys(hooks)) {
    if (hook === startHook || hook === 'onDestroy') continue
    options[hook] = function (...args) {
      const state = states.get(this)
      if (state === 'destroyed' || state === 'destroying') return
      const mixins = state?.mixins ?? prepared ?? []
      if (hook === 'onPause')
        return unwind(this, mixins, hook, args, hooks[hook], mixins.length)
      for (const { handler } of mixins) {
        if (states.get(this) !== state) return
        handler[hook]?.apply(this, args)
      }
      if (states.get(this) === state) hooks[hook]?.apply(this, args)
    }
  }
  prepared = install(options)
  return options
}
