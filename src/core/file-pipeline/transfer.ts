export const METHOD = 'zml.downloadFile'
export const DEFAULT_TIMEOUT = 60000

export interface TransferChangeEvent {
  data?: {
    readyState?: string
  }
}

export type TransferFile = {
  params?: Record<string, unknown>
  readyState?: string
  filePath?: string
  errMsg?: string
  cancel?: () => unknown
  on(event: string, listener: (event?: TransferChangeEvent) => void): void
  off(event: string, listener: (event?: TransferChangeEvent) => void): void
}

// A queued file may already be terminal when its owner attaches the listener.
export function observeTransfer(
  file: TransferFile,
  done: (error: Error | null, path?: string) => void,
): () => void {
  let active = true
  function detach() {
    if (!active) return
    active = false
    file.off('change', change)
  }
  function change(event?: TransferChangeEvent) {
    const state = event?.data?.readyState ?? file.readyState
    if (
      !active ||
      typeof state !== 'string' ||
      !['transferred', 'error', 'canceled'].includes(state)
    )
      return
    detach()
    if (state === 'transferred') done(null, file.filePath)
    else done(new Error(file.errMsg || 'File transfer ' + state))
  }
  file.on('change', change)
  try {
    change()
  } catch (error) {
    detach()
    throw error
  }
  return detach
}

export function validate(
  url: unknown,
  convertImage: unknown,
  timeout: unknown,
): void {
  if (typeof url !== 'string' || !/^https?:\/\/[^/\s?#]+[^\s]*$/i.test(url))
    throw new Error('downloadFile requires an HTTP or HTTPS URL')
  if (typeof convertImage !== 'boolean')
    throw new TypeError('convertImage must be a boolean')
  if (
    typeof timeout !== 'number' ||
    !Number.isInteger(timeout) ||
    timeout <= 0 ||
    timeout > 2147483647
  )
    throw new RangeError('Invalid downloadFile timeout')
}
