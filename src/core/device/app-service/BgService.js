import { _r } from '../../../shared/platform.js'
import { stringify } from '../../common/qs.js'
import { Permission } from '../permission/permission.js'
const { showToast } = _r('@zos/interaction')
const { EventBus } = _r('@zos/utils')
const appService = _r('@zos/app-service')

const BG_PERMISSIONS = ['device:os.bg_service']

class BackgroundService {
  constructor(url) {
    this.url = url
    this._onMessage = null
    this._callbacks = new Map()
    this.BgService = null
  }

  get onMessage() {
    return this._onMessage
  }

  set onMessage(val) {
    if (!this.BgService) return
    const bus = this.BgService._eventBus
    if (this._listener) bus.off('bgServiceMessage', this._listener)
    this._onMessage = val
    this._listener =
      val &&
      ((source, data) => {
        if (
          this._onMessage === val &&
          (source === undefined || source === this.url)
        )
          val(data)
      })
    if (this._listener) bus.on('bgServiceMessage', this._listener)
  }

  get isRunning() {
    return (
      Permission.status(BG_PERMISSIONS) === 2 &&
      appService.getAllAppServices().includes(this.url)
    )
  }

  postMessage(params) {
    this.BgService?._eventBus.emit('clientMessage', this.url, params)
  }

  postEvent(params, cb) {
    if (!params) {
      return cb?.({
        error: new Error('postEvent need params'),
      })
    }

    return this.start(params, cb)
  }

  _track(cb) {
    if (!cb) return
    const reply = (result) => {
      const callback = this._callbacks.get(reply)
      this._callbacks.delete(reply)
      callback?.(result)
    }
    this._callbacks.set(reply, cb)
    return reply
  }

  start(params, cb) {
    if (!this.BgService)
      return cb?.({ error: new Error('Service handle released') })
    cb = this._track(cb)
    const waiting = this.BgService._waiting
    const task = {
      handle: this,
      cancel: (error) => {
        if (!waiting.delete(task)) return
        task.unsubscribe?.()
        if (error) cb?.({ error })
      },
    }
    waiting.add(task)
    task.unsubscribe = Permission.request(BG_PERMISSIONS, (result) => {
      if (!waiting.has(task)) return
      if (result.error) return task.cancel(result.error)
      this._enqueue('start', params, cb, task)
    })
  }

  stop(params, cb) {
    if (!this.BgService)
      return cb?.({ error: new Error('Service handle released') })
    for (const task of Array.from(this.BgService._waiting)) {
      if (task.handle.url === this.url)
        task.cancel(new Error('Service start canceled'))
    }
    if (this.BgService) this._enqueue('stop', params, this._track(cb))
  }

  _enqueue(method, params, cb, task) {
    const owner = this.BgService
    owner.enqueue(this.url, (next) => {
      if (task && !owner._waiting.delete(task)) return next()
      const finish = (info) => {
        try {
          if (this.BgService && cb) cb(info)
        } finally {
          next()
        }
      }
      let running
      try {
        if (method === 'stop' && Permission.status(BG_PERMISSIONS) !== 2) {
          throw new Error('Background service permission required')
        }
        running = appService.getAllAppServices().includes(this.url)
      } catch (error) {
        return finish({ error })
      }
      if (method === 'stop' && !running) return finish({ file: this.url })
      this._command(
        method === 'start' && running ? 'running' : method,
        params,
        finish,
      )
    })
  }

  _command(action, params, cb) {
    let finished = false
    const complete = (info) => {
      if (finished) return
      finished = true
      if (info?.error) return cb(info)
      if (!info?.result) {
        if (this.BgService && showToast)
          showToast({
            content:
              action === 'stop'
                ? `stop service[${this.url}] error`
                : 'start service error',
          })
        return cb({ error: new Error(info?.file ?? this.url) })
      }
      if (action === 'start' && this.BgService && showToast)
        showToast({ content: 'start service success' })
      cb(info)
    }
    const method = action === 'stop' ? 'stop' : 'start'
    const options = { file: this.url, complete_func: complete }
    let result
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
      return complete({ error })
    }
    if (result !== 0 && result !== true)
      complete({ error: new Error(String(result)) })
  }

  toString() {
    return `BgService {url=${this.url} status=${
      this.isRunning ? 'running' : 'stop'
    }}`
  }
}

export class BgServiceMgr {
  constructor(
    eventBus = new EventBus(),
    waiting = new Set(),
    queues = new Map(),
  ) {
    this._queues = queues
    this._waiting = waiting
    this._pages = new Map()
    this._instance = new Map()
    this._eventBus = eventBus
    this._onMessage = null
  }

  enqueue(url, command) {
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
      if (queue.length) queue[0](next)
      else this._queues.delete(url)
    }
    command(next)
  }

  createPage(id) {
    if (this._pages.has(id)) return this._pages.get(id)
    const page = new BgServiceMgr(this._eventBus, this._waiting, this._queues)
    page._moduleKey = id ?? page
    this._pages.set(page._moduleKey, page)
    return page
  }

  releasePage(page) {
    page.disposePage()
    page.offMessage()
    if (this._pages.get(page._moduleKey) === page)
      this._pages.delete(page._moduleKey)
  }

  instance(url) {
    if (this._instance.has(url)) {
      const ins = this._instance.get(url)
      ins.BgService = this
      return ins
    }

    const bgService = new BackgroundService(url)
    bgService.BgService = this
    this._instance.set(url, bgService)
    return bgService
  }

  postMessage(params) {
    if (this._serviceUrl !== null)
      this._eventBus.emit('bgServiceMessage', this._serviceUrl, params)
  }

  get onMessage() {
    return this._onMessage
  }

  set onMessage(cb) {
    if (this._listener) this._eventBus.off('clientMessage', this._listener)
    this._onMessage = cb
    this._listener =
      cb &&
      ((target, data) => {
        if (
          this._onMessage === cb &&
          (this._serviceUrl === undefined || this._serviceUrl === target)
        )
          cb(data)
      })
    if (this._listener) this._eventBus.on('clientMessage', this._listener)
  }

  stopAll() {
    try {
      this._instance.forEach((service) => service.stop())
    } finally {
      this.disposePage()
    }
  }

  offMessage() {
    this.onMessage = null
  }

  disposePage() {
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

  disposeService() {
    this.offMessage()
  }

  disposeApp() {
    this._queues.clear()
    for (const page of this._pages.values()) this.releasePage(page)
    this.disposePage()
    this.disposeService()
  }
}
