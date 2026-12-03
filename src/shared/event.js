export class EventBus {
  constructor() {
    this.listeners = new Map()
  }

  on(type, cb) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, [])
    }

    this.listeners.get(type).push(cb)
  }

  off(type, cb) {
    if (!type) return

    if (cb) {
      const cbs = this.listeners.get(type)

      if (!cbs) return
      const index = cbs.findIndex((i) => i === cb || i.listener === cb)

      if (index >= 0) {
        cbs.splice(index, 1)
        if (!cbs.length) this.listeners.delete(type)
      }
    } else {
      this.listeners.delete(type)
    }
  }

  emit(type, ...args) {
    for (const cb of this.listeners.get(type)?.slice() ?? []) {
      cb && cb(...args)
    }
  }

  clear() {
    this.listeners.clear()
  }

  once(type, cb) {
    let fired = false
    const onceCb = (...args) => {
      if (fired) return
      fired = true
      this.off(type, onceCb)
      cb(...args)
    }
    onceCb.listener = cb
    this.on(type, onceCb)
  }

  count(type) {
    return (this.listeners.get(type) ?? []).length
  }
}
