import { url } from './const'

export function createUpload(page, layout, route) {
  if (!url) {
    layout.updateTxtError('Configure a sync server first')
    return null
  }
  let active = true
  let busy = false
  return {
    async send(data) {
      if (!active || busy) return
      busy = true
      try {
        layout.updateTxtUploading()
        const result = await page.httpRequest({
          method: 'post',
          url: url.replace(/\/$/, '') + route,
          body: data,
        })
        if (!(result.status >= 200 && result.status < 300))
          throw new Error('HTTP ' + result.status)
        if (active) layout.updateTxtSuccess()
      } catch (error) {
        if (active) {
          layout.updateTxtError()
          page.error('Sync failed: %s', error?.message || String(error))
        }
      } finally {
        busy = false
      }
    },
    stop() {
      active = false
    },
  }
}
