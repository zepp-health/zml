const hasOwnProperty = Object.prototype.hasOwnProperty

export function merge<T extends object, S extends object>(
  dest: T,
  src: S,
): T & S {
  Object.getOwnPropertyNames(src).forEach(
    function forEachOwnPropertyName(name) {
      if (hasOwnProperty.call(dest, name)) {
        return
      }

      const descriptor = Object.getOwnPropertyDescriptor(src, name)
      if (descriptor) Object.defineProperty(dest, name, descriptor)
    },
  )

  return dest as T & S
}
