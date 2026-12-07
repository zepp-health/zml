export interface InputFileEvent {
  filePath?: string | undefined
  fileName?: string | undefined
  params?: unknown
  [key: string]: unknown
}

export type InputFileListener = (event: InputFileEvent) => void

interface NativeSideFileSystem {
  readFile(path: string, opt?: Record<string, unknown>): unknown
  writeFile(path: string, data: unknown, opt?: Record<string, unknown>): unknown
  on(event: 'inputFile', cb: InputFileListener): unknown
  off(event: 'inputFile', cb: InputFileListener): unknown
}

declare const fs: NativeSideFileSystem

export const fileSystem = {
  readFile(path: string, opt: Record<string, unknown> = {}): unknown {
    return fs.readFile(path, opt)
  },
  writeFile(
    path: string,
    data: unknown,
    opt: Record<string, unknown> = {},
  ): unknown {
    return fs.writeFile(path, data, opt)
  },
  onInputFile(cb: InputFileListener) {
    if (typeof fs !== 'undefined') fs.on('inputFile', cb)
    return this
  },
  offInputFile(cb: InputFileListener) {
    if (typeof fs !== 'undefined') fs.off('inputFile', cb)
    return this
  },
}
