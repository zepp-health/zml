import { METHOD, observeTransfer, validate } from './transfer.ts'
import type { TransferFile } from './transfer.ts'

export interface DownloadSuccessEvent {
  statusCode?: number
  filePath?: string
  tempFilePath?: string
}

export interface DownloadFailEvent {
  message?: string
}

export interface DownloadTask {
  onSuccess?: ((e?: DownloadSuccessEvent) => void) | undefined
  onFail?: ((e?: DownloadFailEvent) => void) | undefined
  cancel?: () => unknown
}

export interface ConvertOptions {
  filePath: string
  targetFilePath: string
  timeout: number
}

export interface ConvertResult {
  targetFilePath?: string
}

type Reply = (error: Error | null, ok?: boolean) => void

export interface SideMessaging {
  registerRequestMethod(
    method: string,
    handler: (
      req: { params?: Record<string, unknown> },
      reply: Reply,
    ) => unknown,
  ): () => void
}

export interface FilePipelineSideHost {
  messaging: SideMessaging
  error(...args: unknown[]): void
  download(
    url: string,
    options: { filePath: string; timeout: number },
  ): DownloadTask
  convert(options: ConvertOptions): Promise<ConvertResult | undefined>
  sendFile(path: string, params: Record<string, unknown>): TransferFile
}

type JobParams = {
  id: string
  url: string
  convertImage?: boolean
  timeout: number
}
type Connection = ReturnType<typeof connect>
type Task = ReturnType<typeof startJob>

const connections = new WeakMap<SideMessaging, Connection>()

function toError(error: unknown): Error {
  if (error instanceof Error) return error
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string' &&
    (error as { message: string }).message
  ) {
    return new Error((error as { message: string }).message)
  }
  return new Error(String(error))
}

function startJob(
  host: FilePipelineSideHost,
  { id, url, convertImage, timeout }: JobParams,
  reply: Reply | undefined,
) {
  const urlPath = url.split(/[?#]/)[0] ?? ''
  const extension = /\.([a-z0-9]{1,10})$/i.exec(urlPath)?.[1]
  const name =
    'zml-download-' + id + '.' + (convertImage ? 'png' : extension || 'bin')
  const source = 'data://download/' + name
  const target = 'data://download/converted-' + name
  let activeTask: { cancel?: () => unknown } | undefined,
    detach: (() => void) | undefined,
    stopped: Error | undefined,
    rejectStage: ((error: Error) => void) | undefined,
    canceling: Promise<void> | undefined
  function respond(error: Error | null) {
    const send = reply
    reply = undefined
    if (send)
      Promise.resolve()
        .then(() => send(error, !error))
        .catch((e: unknown) => host.error('File pipeline reply failed', e))
  }
  const paths = [source]
  const abort = (error: Error) => {
    if (!reply) return
    stopped = error
    respond(error)
    rejectStage?.(error)
    try {
      canceling = Promise.resolve(activeTask?.cancel?.())
        .then(() => undefined)
        .catch((e: unknown) => host.error('File cancellation failed', e))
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
      let downloadTask: DownloadTask | undefined
      const downloaded = await new Promise<string>((resolve, reject) => {
        rejectStage = reject
        downloadTask = host.download(url, { filePath: name, timeout })
        activeTask = downloadTask
        downloadTask.onFail = (e?: DownloadFailEvent) =>
          reject(new Error(e?.message || 'Download failed'))
        downloadTask.onSuccess = (e?: DownloadSuccessEvent) => {
          const code = e?.statusCode
          if (!(typeof code === 'number' && code >= 200 && code < 300))
            reject(new Error('Download HTTP status ' + code))
          else if (e?.filePath || e?.tempFilePath)
            resolve((e.filePath || e.tempFilePath)!)
          else reject(new Error('Download returned no file path'))
        }
      }).finally(() => {
        if (downloadTask)
          downloadTask.onSuccess = downloadTask.onFail = undefined
        activeTask = rejectStage = undefined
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
      await new Promise<void>((resolve, reject) => {
        rejectStage = reject
        const transfer = host.sendFile(paths[paths.length - 1]!, {
          zmlDownload: id,
        })
        activeTask = transfer
        detach = observeTransfer(transfer, (error) =>
          error ? reject(error) : resolve(),
        )
      })
      respond(null)
    } catch (error) {
      respond(toError(error))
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

function connect(messaging: SideMessaging) {
  const owners = new Set<FilePipelineSideHost>()
  const jobs = new Map<string, Task>()
  const release = messaging.registerRequestMethod(
    METHOD,
    ({ params }: { params?: Record<string, unknown> }, reply: Reply) => {
      try {
        const id = params?.['id']
        if (typeof id !== 'string' || !/^\d{1,16}-\d{1,16}-\d{1,10}$/.test(id))
          throw new Error('Invalid file pipeline request ID')
        const p = params!
        if (p['cancel'] === true) {
          jobs.get(id)?.abort(new Error('File download canceled'))
          return reply(null, true)
        }
        const url = p['url']
        const convertImage = p['convertImage']
        const timeout = p['timeout']
        validate(url, convertImage, timeout)
        if (jobs.has(id)) throw new Error('File download already active')
        const host = owners.values().next().value
        if (!host) throw new Error('File pipeline service has no active host')
        const job = startJob(
          host,
          {
            id,
            url: url as string,
            convertImage: convertImage as boolean,
            timeout: timeout as number,
          },
          reply,
        )
        jobs.set(id, job)
        job
          .run()
          .catch((error: unknown) =>
            host.error('File pipeline reply failed', error),
          )
          .finally(() => jobs.delete(id))
        return undefined
      } catch (error) {
        return reply(error instanceof Error ? error : new Error(String(error)))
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
  let shared: Connection | undefined
  return {
    onInit(this: FilePipelineSideHost) {
      shared = connections.get(this.messaging)
      if (!shared) {
        shared = connect(this.messaging)
        connections.set(this.messaging, shared)
      }
      shared.owners.add(this)
    },
    onDestroy(this: FilePipelineSideHost) {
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
