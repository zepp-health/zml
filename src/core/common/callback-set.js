export class CallbackSet {
  constructor() {
    this.set = new Set()
  }

  add(cb) {
    this.set.add(cb)
  }

  runAll(...args) {
    for (const cb of Array.from(this.set)) {
      if (this.set.has(cb)) cb(...args)
    }
  }

  remove(cb) {
    if (cb) {
      this.set.delete(cb)
    } else {
      this.set.clear()
    }
  }
}
