export const METHOD = 'zml.downloadFile'
export const DEFAULT_TIMEOUT = 60000

// A queued file may already be terminal when its owner attaches the listener.
export function observeTransfer(file, done) {
  let active = true
  function detach() {
    if (!active) return
    active = false
    file.off('change', change)
  }
  function change(event) {
    const state = event?.data?.readyState ?? file.readyState
    if (!active || !['transferred', 'error', 'canceled'].includes(state)) return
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

export function validate(url, convertImage, timeout) {
  if (typeof url !== 'string' || !/^https?:\/\/[^/\s?#]+[^\s]*$/i.test(url))
    throw new Error('downloadFile requires an HTTP or HTTPS URL')
  if (typeof convertImage !== 'boolean')
    throw new TypeError('convertImage must be a boolean')
  if (!Number.isInteger(timeout) || timeout <= 0 || timeout > 2147483647)
    throw new RangeError('Invalid downloadFile timeout')
}
