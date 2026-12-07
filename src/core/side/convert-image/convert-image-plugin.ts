import { convertLib } from './convert.ts'

export function convertPlugin(opt: Record<string, unknown>): void {
  opt['convert'] = function (opts: Record<string, unknown>): Promise<unknown> {
    return convertLib.convert(opts)
  }
}

export { convertLib }

export const API_LEVEL = __API_LEVEL__

convertPlugin.pluginId = 'zml.convert-image'
