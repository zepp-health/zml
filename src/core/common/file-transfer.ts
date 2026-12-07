import { isSideService } from '../../shared/platform.ts'

export type FileListener = (file: unknown) => void

export interface FileTransfer {
  inbox: {
    getNextFile(): unknown
    on(event: string, listener: () => void): unknown
    off(event: string, listener: () => void): unknown
  }
  outbox?:
    | {
        enqueueFile(path: string, opts?: unknown): unknown
      }
    | undefined
}

export interface FileTransferLib {
  canUseFileTransfer(): boolean
  init(): void
  acquire(cb?: FileListener | undefined): () => void
  onFile(cb?: FileListener | undefined): this
  onSideServiceFileFinished(cb?: FileListener | undefined): this
  emitFile(): this
  offFile(cb?: FileListener | undefined): this
  getFile(): unknown
  sendFile(path: string, opts?: unknown): unknown
}

export function getFileTransfer(
  fileTransfer?: FileTransfer | null | undefined,
): FileTransferLib {
  const receivers = new Set<FileListener>()
  let owners = 0
  let inboxEvent: string | undefined
  let draining = false

  function receiveFile() {
    if (draining || fileTransfer == null) return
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
  const lib: FileTransferLib = {
    canUseFileTransfer() {
      if (fileTransfer == null) {
        console.log('WARNING: FileTransfer require API_LEVEL 3.0')
        return false
      }
      return true
    },
    init() {
      if (!this.canUseFileTransfer() || fileTransfer == null) {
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
      if (!this.canUseFileTransfer() || fileTransfer == null) {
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
      if (!this.canUseFileTransfer() || fileTransfer == null) {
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
  return lib
}
