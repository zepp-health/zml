import { _r } from '../../../shared/platform.ts'
import { stringify } from '../../common/qs.ts'
import { Permission } from '../permission/permission.ts'
import type { PermissionResult } from '../permission/permission.ts'

type Message = unknown
export type CommandInfo = { error?: unknown; result?: unknown; file?: string }
type CommandCallback = (info: CommandInfo) => void
type Command = (next: () => void) => void
type PageKey = string | number | BgServiceMgr
type Task = {
  handle: BackgroundService
  cancel: (error?: unknown) => void
  unsubscribe?: (() => void) | undefined
}
type MessageListener = ((source?: unknown, data?: Message) => void) & {
  listener?: MessageListener
}

interface AppServiceCommandOptions {
  file: string
  param?: string
  complete_func: (info?: CommandInfo) => void
  [key: string]: unknown
}

const { showToast } = _r('@zos/interaction')
const { EventBus } = _r('@zos/utils')
const appService = _r('@zos/app-service')

const BG_PERMISSIONS = ['device:os.bg_service']

export class BackgroundService {
  url: string
  _onMessage: ((data: Message) => void) | null
  _callbacks: Map<(info: CommandInfo) => void, CommandCallback>
  BgService: BgServiceMgr | null
  _listener?: MessageListener | null

  constructor(url: string) {
    this.url = url
    this._onMessage = null
    this._callbacks = new Map()
    this.BgService = null
  }

  get onMessage(): ((data: Message) => void) | null {
    return this._onMessage
  }

  set onMessage(val: ((data: Message) => void) | null) {
    if (!this.BgService) return
    const bus = this.BgService._eventBus
    if (this._listener) bus.off('bgServiceMessage', this._listener)
    this._onMessage = val
    this._listener =
      val &&
      ((source: unknown, data: Message) => {
        if (
          this._onMessage === val &&
          (source === undefined || source === this.url)
        )
          val(data)
      })
    if (this._listener) bus.on('bgServiceMessage', this._listener)
  }

  get isRunning(): boolean {
    return (
      Permission.status(BG_PERMISSIONS) === 2 &&
      appService.getAllAppServices!().includes(this.url)
    )
  }

  postMessage(params: unknown): void {
    this.BgService?._eventBus.emit('clientMessage', this.url, params)
  }

  postEvent(params: Record<string, unknown>, cb?: CommandCallback): void {
    if (!params) {
      cb?.({
        error: new Error('postEvent need params'),
      })
      return
    }

    this.start(params, cb)
  }

  _track(cb?: CommandCallback): ((info: CommandInfo) => void) | undefined {
    if (!cb) return
    const reply = (result: CommandInfo) => {
      const callback = this._callbacks.get(reply)
      this._callbacks.delete(reply)
      callback?.(result)
    }
    this._callbacks.set(reply, cb)
    return reply
  }

  start(params: Record<string, unknown> = {}, cb?: CommandCallback): void {
    if (!this.BgService) {
      if (cb) cb({ error: new Error('Service handle released') })
      return
    }
    const tracked = this._track(cb)
    const owner = this.BgService
    const waiting = owner._waiting
    const task: Task = {
      handle: this,
      cancel: (error: unknown) => {
        if (!waiting.delete(task)) return
        task.unsubscribe?.()
        if (error) tracked?.({ error })
      },
    }
    waiting.add(task)
    task.unsubscribe =
      Permission.request(BG_PERMISSIONS, (result: PermissionResult) => {
        if (!waiting.has(task)) return
        if (result.error) return task.cancel(result.error)
        this._enqueue('start', params, tracked, task)
      }) ?? undefined
  }

  stop(params: Record<string, unknown> = {}, cb?: CommandCallback): void {
    if (!this.BgService) {
      if (cb) cb({ error: new Error('Service handle released') })
      return
    }
    for (const task of Array.from(this.BgService._waiting)) {
      if (task.handle.url === this.url)
        task.cancel(new Error('Service start canceled'))
    }
    if (this.BgService) this._enqueue('stop', params, this._track(cb))
  }

  _enqueue(
    method: string,
    params: Record<string, unknown>,
    cb: ((info: CommandInfo) => void) | undefined,
    task?: Task,
  ): void {
    const owner = this.BgService
    if (!owner) return
    owner.enqueue(this.url, (next: () => void) => {
      if (task && !owner._waiting.delete(task)) return next()
      const finish = (info: CommandInfo) => {
        try {
          if (this.BgService && cb) cb(info)
        } finally {
          next()
        }
      }
      let running: boolean
      try {
        if (method === 'stop' && Permission.status(BG_PERMISSIONS) !== 2) {
          throw new Error('Background service permission required')
        }
        running = appService.getAllAppServices!().includes(this.url)
      } catch (error) {
        finish({ error })
        return
      }
      if (method === 'stop' && !running) {
        finish({ file: this.url })
        return
      }
      this._command(
        method === 'start' && running ? 'running' : method,
        params,
        finish,
      )
    })
  }

  _command(
    action: string,
    params: Record<string, unknown>,
    cb: CommandCallback,
  ): void {
    let finished = false
    const complete = (info?: CommandInfo) => {
      if (finished) return
      finished = true
      if (info?.error) {
        cb(info)
        return
      }
      if (!info?.result) {
        if (this.BgService && showToast)
          showToast({
            content:
              action === 'stop'
                ? `stop service[${this.url}] error`
                : 'start service error',
          })
        cb({ error: new Error(info?.file ?? this.url) })
        return
      }
      if (action === 'start' && this.BgService && showToast)
        showToast({ content: 'start service success' })
      cb(info)
    }
    const method = action === 'stop' ? 'stop' : 'start'
    const options: AppServiceCommandOptions = {
      file: this.url,
      complete_func: complete,
    }
    let result: unknown
    try {
      if (method === 'start')
        options.param = stringify({
          ...params,
          _u: this.url,
          _s: 'm',
          _a: action,
        })
      result = appService[method](options)
    } catch (error) {
      if (finished) throw error
      complete({ error })
      return
    }
    if (result !== 0 && result !== true)
      complete({ error: new Error(String(result)) })
  }

  toString(): string {
    return `BgService {url=${this.url} status=${
      this.isRunning ? 'running' : 'stop'
    }}`
  }
}

export class BgServiceMgr {
  _queues: Map<string, Command[]>
  _waiting: Set<Task>
  _pages: Map<PageKey, BgServiceMgr>
  _instance: Map<string, BackgroundService>
  _eventBus: ZosEventBusInstance
  _onMessage: ((data: Message) => void) | null
  _listener?: MessageListener | null
  _moduleKey?: PageKey
  _serviceUrl?: string | null

  constructor(
    eventBus: ZosEventBusInstance = new EventBus(),
    waiting = new Set<Task>(),
    queues = new Map<string, Command[]>(),
  ) {
    this._queues = queues
    this._waiting = waiting
    this._pages = new Map()
    this._instance = new Map()
    this._eventBus = eventBus
    this._onMessage = null
  }

  enqueue(url: string, command: Command): void {
    const existing = this._queues.get(url)
    if (existing) {
      existing.push(command)
      return
    }
    const queue = [command]
    this._queues.set(url, queue)
    const next = () => {
      if (this._queues.get(url) !== queue) return
      queue.shift()
      const head = queue[0]
      if (head) head(next)
      else this._queues.delete(url)
    }
    command(next)
  }

  createPage(id?: PageKey): BgServiceMgr {
    if (id !== undefined && this._pages.has(id)) return this._pages.get(id)!
    const page = new BgServiceMgr(this._eventBus, this._waiting, this._queues)
    page._moduleKey = id ?? page
    this._pages.set(page._moduleKey, page)
    return page
  }

  releasePage(page: BgServiceMgr): void {
    page.disposePage()
    page.offMessage()
    if (
      page._moduleKey !== undefined &&
      this._pages.get(page._moduleKey) === page
    )
      this._pages.delete(page._moduleKey)
  }

  instance(url: string): BackgroundService {
    if (this._instance.has(url)) {
      const ins = this._instance.get(url)!
      ins.BgService = this
      return ins
    }

    const bgService = new BackgroundService(url)
    bgService.BgService = this
    this._instance.set(url, bgService)
    return bgService
  }

  postMessage(params: unknown): void {
    if (this._serviceUrl !== null)
      this._eventBus.emit('bgServiceMessage', this._serviceUrl, params)
  }

  get onMessage(): ((data: Message) => void) | null {
    return this._onMessage
  }

  set onMessage(cb: ((data: Message) => void) | null) {
    if (this._listener) this._eventBus.off('clientMessage', this._listener)
    this._onMessage = cb
    this._listener =
      cb &&
      ((target: unknown, data: Message) => {
        if (
          this._onMessage === cb &&
          (this._serviceUrl === undefined || this._serviceUrl === target)
        )
          cb(data)
      })
    if (this._listener) this._eventBus.on('clientMessage', this._listener)
  }

  stopAll(): void {
    try {
      this._instance.forEach((service) => service.stop())
    } finally {
      this.disposePage()
    }
  }

  offMessage(): void {
    this.onMessage = null
  }

  disposePage(): void {
    for (const task of this._waiting) {
      if (task.handle.BgService === this) task.cancel()
    }
    this._instance.forEach((v) => {
      v.onMessage = null
      v._callbacks.clear()
      v.BgService = null
    })

    this._instance.clear()
  }

  disposeService(): void {
    this.offMessage()
  }

  disposeApp(): void {
    this._queues.clear()
    for (const page of this._pages.values()) this.releasePage(page)
    this.disposePage()
    this.disposeService()
  }
}
