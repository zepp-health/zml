import { METHOD, observeTransfer, validate } from './transfer.js'

const connections = new WeakMap()

function startJob(host, { id, url, convertImage, timeout }, reply) {
  const extension = /\.([a-z0-9]{1,10})$/i.exec(url.split(/[?#]/)[0])?.[1]
  const name =
    'zml-download-' + id + '.' + (convertImage ? 'png' : extension || 'bin')
  const source = 'data://download/' + name
  const target = 'data://download/converted-' + name
  let task, detach, stopped, rejectStage, canceling
  function respond(error) {
    const send = reply
    reply = undefined
    if (send)
      Promise.resolve()
        .then(() => send(error, !error))
        .catch((e) => host.error('File pipeline reply failed', e))
  }
  const paths = [source]
  const abort = (error) => {
    if (!reply) return
    stopped = error
    respond(error)
    rejectStage?.(error)
    try {
      canceling = Promise.resolve(task?.cancel()).catch((e) =>
        host.error('File cancellation failed', e),
      )
    } catch (e) {
      host.error('File cancellation failed', e)
    }
  }
  const timer = setTimeout(
    () => abort(new Error('File pipeline timed out')),
    timeout,
  )
  async function run() {
    try {
      const downloaded = await new Promise((resolve, reject) => {
        rejectStage = reject
        task = host.download(url, { filePath: name, timeout })
        task.onFail = (e) => reject(new Error(e?.message || 'Download failed'))
        task.onSuccess = (e) => {
          if (!(e?.statusCode >= 200 && e.statusCode < 300))
            reject(new Error('Download HTTP status ' + e?.statusCode))
          else if (e.filePath || e.tempFilePath)
            resolve(e.filePath || e.tempFilePath)
          else reject(new Error('Download returned no file path'))
        }
      }).finally(() => {
        if (task) task.onSuccess = task.onFail = undefined
        task = rejectStage = undefined
      })
      paths[0] = downloaded
      if (stopped) throw stopped
      if (convertImage) {
        paths.push(target)
        const result = await host.convert({
          filePath: downloaded,
          targetFilePath: target,
          timeout,
        })
        if (!result?.targetFilePath)
          throw new Error('Conversion returned no file path')
        paths[1] = result.targetFilePath
        if (stopped) throw stopped
      }
      await new Promise((resolve, reject) => {
        rejectStage = reject
        task = host.sendFile(paths[paths.length - 1], {
          zmlDownload: id,
        })
        detach = observeTransfer(task, (error) =>
          error ? reject(error) : resolve(),
        )
      })
      respond(null)
    } catch (error) {
      respond(
        error instanceof Error
          ? error
          : new Error(error?.message || String(error)),
      )
    } finally {
      clearTimeout(timer)
      detach?.()
      await canceling
      // Conversion cannot be canceled; keep its files until its promise settles.
      await Promise.all(
        paths.map(async (path) => {
          try {
            await fs.removeFile(path)
          } catch (error) {
            host.error('Cannot remove download temporary file', path, error)
          }
        }),
      )
    }
  }
  return { abort, run }
}

function connect(messaging) {
  const owners = new Set()
  const jobs = new Map()
  const release = messaging.registerRequestMethod(
    METHOD,
    ({ params }, reply) => {
      try {
        const id = params?.id
        if (typeof id !== 'string' || !/^\d{1,16}-\d{1,16}-\d{1,10}$/.test(id))
          throw new Error('Invalid file pipeline request ID')
        if (params.cancel === true) {
          jobs.get(id)?.abort(new Error('File download canceled'))
          return reply(null, true)
        }
        validate(params.url, params.convertImage, params.timeout)
        if (jobs.has(id)) throw new Error('File download already active')
        const host = owners.values().next().value
        const job = startJob(host, params, reply)
        jobs.set(id, job)
        job
          .run()
          .catch((error) => host.error('File pipeline reply failed', error))
          .finally(() => jobs.delete(id))
      } catch (error) {
        return reply(error)
      }
    },
  )
  return {
    owners,
    close() {
      release()
      for (const job of jobs.values())
        job.abort(new Error('File pipeline service destroyed'))
    },
  }
}

export function sidePlugin() {
  let shared
  return {
    onInit() {
      shared = connections.get(this.messaging)
      if (!shared) {
        shared = connect(this.messaging)
        connections.set(this.messaging, shared)
      }
      shared.owners.add(this)
    },
    onDestroy() {
      if (shared?.owners.delete(this) && !shared.owners.size) {
        connections.delete(this.messaging)
        shared.close()
      }
    },
  }
}
sidePlugin.pluginId = 'zml.file-pipeline'
sidePlugin.requires = [
  'zml.messaging',
  'zml.download',
  'zml.convert-image',
  'zml.file-transfer',
]
