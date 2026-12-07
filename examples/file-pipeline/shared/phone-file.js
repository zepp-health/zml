export const phoneFileSource = 'zml.phone-file'
export const selectionKey = phoneFileSource + '.status'

export function readSelection(storage) {
  try {
    return JSON.parse(storage.getItem(selectionKey) || 'null')
  } catch {
    return null
  }
}
