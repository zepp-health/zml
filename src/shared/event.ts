type StoredListener = Function & {
  listener?: Function | undefined
}

export type EventListener<Args extends unknown[] = unknown[]> = ((
  ...args: Args
) => void) & {
  listener?: ((...args: Args) => void) | undefined
}

export class EventBus<
  Events extends Record<string, unknown[]> = Record<string, unknown[]>,
> {
  listeners: Map<string, StoredListener[]>

  constructor() {
    this.listeners = new Map()
  }

  on<K extends keyof Events & string>(
    type: K,
    cb: EventListener<Events[K]>,
  ): void {
    let list = this.listeners.get(type)
    if (!list) {
      list = []
      this.listeners.set(type, list)
    }

    list.push(cb)
  }

  off<K extends keyof Events & string>(
    type: K,
    cb?: (...args: Events[K]) => void,
  ): void {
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

  emit<K extends keyof Events & string>(type: K, ...args: Events[K]): void {
    for (const cb of this.listeners.get(type)?.slice() ?? []) {
      ;(cb as (...a: Events[K]) => void)(...args)
    }
  }

  clear(): void {
    this.listeners.clear()
  }

  once<K extends keyof Events & string>(
    type: K,
    cb: (...args: Events[K]) => void,
  ): void {
    let fired = false
    const onceCb: EventListener<Events[K]> = (...args: Events[K]) => {
      if (fired) return
      fired = true
      this.off(type, onceCb)
      cb(...args)
    }
    onceCb.listener = cb
    this.on(type, onceCb)
  }

  count(type: string): number {
    return (this.listeners.get(type) ?? []).length
  }
}
