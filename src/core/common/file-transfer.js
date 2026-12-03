import { isSideService } from '../../shared/platform.js'

export function getFileTransfer(fileTransfer) {
  const receivers = new Set()
  let owners = 0
  let inboxEvent
  let draining = false

  function receiveFile() {
    if (draining) return
    draining = true
    try {
      while (receivers.size) {
        const file = fileTransfer.inbox.getNextFile()
        if (file == null) break
        for (const cb of Array.from(receivers)) {
          if (!receivers.has(cb)) continue
          try {
            cb(file)
          } catch (error) {
            console.error('File receiver failed', error)
          }
        }
      }
    } finally {
      draining = false
    }
  }
  return {
    canUseFileTransfer() {
      if (fileTransfer == null) {
        console.log('WARNING: FileTransfer require API_LEVEL 3.0')
        return false
      }
      return true
    },
    init() {
      if (!this.canUseFileTransfer()) {
        return
      }

      if (!inboxEvent) {
        const event = isSideService() ? 'file' : 'newfile'
        fileTransfer.inbox.on(event, receiveFile)
        inboxEvent = event
      }
    },
    acquire(cb) {
      this.init()
      this.onFile(cb)
      owners++
      let active = true
      return () => {
        if (!active) return
        active = false
        if (cb) this.offFile(cb)
        if (--owners === 0) this.offFile()
      }
    },
    onFile(cb) {
      if (!cb) {
        return this
      }

      if (!this.canUseFileTransfer()) {
        return this
      }

      if (!receivers.size) {
        // Cold-start files are already queued. Let the host finish onInit first.
        Promise.resolve()
          .then(receiveFile)
          .catch((error) => console.error('Inbox read failed', error))
      }
      receivers.add(cb)
      return this
    },
    onSideServiceFileFinished(cb) {
      return this.onFile(cb)
    },
    emitFile() {
      receiveFile()
      return this
    },
    offFile(cb) {
      if (!this.canUseFileTransfer()) {
        return this
      }

      if (cb) receivers.delete(cb)
      else receivers.clear()
      if (!cb && inboxEvent) {
        fileTransfer.inbox.off(inboxEvent, receiveFile)
        inboxEvent = undefined
      }
      return this
    },
    getFile() {
      if (!this.canUseFileTransfer()) {
        return null
      }

      return fileTransfer.inbox.getNextFile()
    },
    sendFile(path, opts) {
      if (!fileTransfer?.outbox?.enqueueFile) {
        throw new Error('fileTransfer is not available')
      }

      return fileTransfer.outbox.enqueueFile(path, opts)
    },
  }
}
