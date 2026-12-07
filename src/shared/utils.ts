import { Buffer } from './buffer.ts'

export type BinaryData = Buffer | ArrayBuffer | ArrayBufferView

export function isBinary(item: unknown): item is BinaryData {
  return (
    Buffer.isBuffer(item) ||
    item instanceof ArrayBuffer ||
    ArrayBuffer.isView(item)
  )
}

export function isPlainObject(item: unknown): item is Record<string, unknown> {
  return (
    typeof item === 'object' &&
    !isBinary(item) &&
    !Array.isArray(item) &&
    item !== null
  )
}
