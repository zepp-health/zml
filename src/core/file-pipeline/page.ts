import { setTimeout, clearTimeout } from '../../shared/device-setTimeout-3.0.ts'
import {
  DEFAULT_TIMEOUT,
  METHOD,
  observeTransfer,
  validate,
} from './transfer.ts'
import type { TransferFile } from './transfer.ts'

interface PipelineMessaging {
  _downloadSequence?: number
  request(data: unknown, opts?: Record<string, unknown>): Promise<unknown>
}

interface Inbox {
  onFile(listener: (file: TransferFile) => void): void
  offFile(listener: (file: TransferFile) => void): void
}

export interface FilePipelinePageHost {
  _fileTransferLib?: Inbox | null
  messaging: PipelineMessaging
  request(data: unknown, opts?: Record<string, unknown>): Promise<unknown>
  error(...args: unknown[]): void
}

export type DownloadOptions = { convertImage?: boolean; timeout?: number }
type PendingTask = {
  finish: (error: unknown, path?: string) => void
  receive: (file: TransferFile) => void
}

export function pagePlugin() {
  const pending = new Map<string, PendingTask>()
  let inbox: Inbox | null | undefined
  function receive(file: TransferFile) {
    const id = file.params?.['zmlDownload']
    if (typeof id === 'string') pending.get(id)?.receive(file)
  }
  return {
    onInit(this: FilePipelinePageHost) {
      inbox = this._fileTransferLib
    },
    async downloadFile(
      this: FilePipelinePageHost,
      url: string,
      { convertImage = false, timeout = DEFAULT_TIMEOUT }: DownloadOptions = {},
    ): Promise<string> {
      validate(url, convertImage, timeout)
      if (!inbox) throw new Error('File pipeline page is not active')
      const activeInbox = inbox
      const transport = this.messaging
      transport._downloadSequence = (transport._downloadSequence || 0) + 1
      const id =
        Date.now() +
        '-' +
        transport._downloadSequence +
        '-' +
        Math.floor(Math.random() * 1e9)
      return new Promise<string>((resolve, reject) => {
        let detach: (() => void) | undefined,
          timer: ReturnType<typeof setTimeout> | undefined,
          requested = false
        const finish = (error: unknown, path?: string) => {
          if (!pending.delete(id)) return
          clearTimeout(timer)
          // Device QJSC fails when the minifier combines an optional call with this sequence.
          if (detach) detach()
          if (!pending.size) activeInbox.offFile(receive)
          if (error) {
            reject(error)
            if (requested) {
              // The page scope may already be closing; cancellation is best effort.
              try {
                transport
                  .request(
                    { method: METHOD, params: { id, cancel: true } },
                    { timeout: 5000 },
                  )
                  .catch(() => {})
              } catch (e) {
                this.error('File cancellation failed', e)
              }
            }
          } else resolve(path!)
        }
        pending.set(id, {
          finish,
          receive(file) {
            if (detach) return
            try {
              detach = observeTransfer(file, (error, path) =>
                finish(
                  error || (!path && new Error('Missing received file path')),
                  path,
                ),
              )
            } catch (error) {
              finish(error)
            }
          },
        })
        try {
          if (pending.size === 1) activeInbox.onFile(receive)
          timer = setTimeout(
            () => finish(new Error('File download timed out')),
            timeout,
          )
          requested = true
          this.request(
            { method: METHOD, params: { id, url, convertImage, timeout } },
            { timeout },
          ).catch((error: unknown) => finish(error))
        } catch (error) {
          finish(error)
        }
      })
    },
    onDestroy() {
      for (const task of pending.values())
        task.finish(new Error('File pipeline page destroyed'))
      inbox = null
    },
  }
}
pagePlugin.pluginId = 'zml.file-pipeline'
pagePlugin.requires = ['zml.messaging', 'zml.file-transfer']
