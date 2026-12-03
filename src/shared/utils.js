import { Buffer } from './buffer.js'

export function isBinary(item) {
  return (
    Buffer.isBuffer(item) ||
    item instanceof ArrayBuffer ||
    ArrayBuffer.isView(item)
  )
}

export function isPlainObject(item) {
  return (
    typeof item === 'object' &&
    !isBinary(item) &&
    !Array.isArray(item) &&
    item !== null
  )
}
