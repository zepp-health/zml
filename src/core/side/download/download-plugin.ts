interface NativeDownloader {
  downloadFile(opts: Record<string, unknown>): unknown
}

interface NativeNetwork {
  downloader: NativeDownloader
}

declare const network: NativeNetwork

export function downloadPlugin(opt: Record<string, unknown>): void {
  opt['download'] = function (
    url: string,
    opts: Record<string, unknown> = {},
  ): unknown {
    const task = network.downloader.downloadFile({
      url,
      ...opts,
    })

    return task
  }
}

export const API_LEVEL = __API_LEVEL__

downloadPlugin.pluginId = 'zml.download'
