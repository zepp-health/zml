import { _r } from '../../shared/platform.ts'

export type QsValue = string | QsValue[] | { [key: string]: QsValue }

export function stringify(obj: Record<string, unknown>): string {
  if (!obj || typeof obj !== 'object') {
    throw new Error('obj is required and must be an object')
  }

  const parts: string[] = []

  for (let [key, value] of Object.entries(obj)) {
    key = encodeURIComponent(key)

    if (Array.isArray(value)) {
      value.forEach((item: unknown) => {
        parts.push(`${key}[]=${encodeURIComponent(String(item))}`)
      })
    } else {
      parts.push(`${key}=${encodeURIComponent(String(value))}`)
    }
  }

  return parts.join('&')
}

export function parse(query: string): Record<string, QsValue> {
  return _r('@zos/utils').qs.parse(query)
}
