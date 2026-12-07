interface NativeImage {
  convert(opts: Record<string, unknown>): Promise<unknown>
}

declare const image: NativeImage

export const convertLib = {
  convert(opts: Record<string, unknown>): Promise<unknown> {
    return image.convert(opts)
  },
}
