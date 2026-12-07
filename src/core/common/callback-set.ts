export class CallbackSet<Args extends unknown[] = unknown[]> {
  private readonly set = new Set<(...args: Args) => unknown>()

  add(cb: (...args: Args) => unknown): void {
    this.set.add(cb)
  }

  runAll(...args: Args): void {
    for (const cb of Array.from(this.set)) {
      if (this.set.has(cb)) cb(...args)
    }
  }

  remove(cb?: (...args: Args) => unknown): void {
    if (cb) {
      this.set.delete(cb)
    } else {
      this.set.clear()
    }
  }
}
