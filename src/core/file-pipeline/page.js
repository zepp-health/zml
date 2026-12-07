import { setTimeout, clearTimeout } from '../../shared/device-setTimeout-3.0.js'
import {
  DEFAULT_TIMEOUT,
  METHOD,
  observeTransfer,
  validate,
} from './transfer.js'

export function pagePlugin() {
  const pending = new Map()
  let inbox
  function receive(file) {
    pending.get(file.params?.zmlDownload)?.receive(file)
  }
  return {
    onInit() {
      inbox = this._fileTransferLib
    },
    async downloadFile(
      url,
      { convertImage = false, timeout = DEFAULT_TIMEOUT } = {},
    ) {
      validate(url, convertImage, timeout)
      if (!inbox) throw new Error('File pipeline page is not active')
      const transport = this.messaging
      transport._downloadSequence = (transport._downloadSequence || 0) + 1
      const id =
        Date.now() +
        '-' +
        transport._downloadSequence +
        '-' +
        Math.floor(Math.random() * 1e9)
      return new Promise((resolve, reject) => {
        let detach,
          timer,
          requested = false
        const finish = (error, path) => {
          if (!pending.delete(id)) return
          clearTimeout(timer)
          // Device QJSC fails when the minifier combines an optional call with this sequence.
          if (detach) detach()
          if (!pending.size) inbox.offFile(receive)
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
          } else resolve(path)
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
          if (pending.size === 1) inbox.onFile(receive)
          timer = setTimeout(
            () => finish(new Error('File download timed out')),
            timeout,
          )
          requested = true
          this.request(
            { method: METHOD, params: { id, url, convertImage, timeout } },
            { timeout },
          ).catch((error) => finish(error))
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
