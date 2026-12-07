type LogArgs = unknown[]

export interface SideLogger {
  scope?: string | undefined
  name?: string | undefined
  log(...args: LogArgs): void
  error(...args: LogArgs): void
  debug(...args: LogArgs): void
}

interface NativeLoggerGlobal {
  getLogger(name?: string): SideLogger
}

interface SideServiceAppInfoGlobal {
  appInfo: {
    app: {
      appName?: string | undefined
    }
  }
}

export interface LoggerPluginHost {
  logger?: SideLogger | undefined
  log?: (...args: LogArgs) => void
  error?: (...args: LogArgs) => void
  debug?: (...args: LogArgs) => void
}

declare const Logger: NativeLoggerGlobal
declare const sideService: SideServiceAppInfoGlobal

export function loggerPlugin() {
  return {
    onInit(this: LoggerPluginHost): void {
      this.logger = Logger.getLogger(sideService.appInfo.app.appName)
      this.logger.scope = sideService.appInfo.app.appName
      this.logger.name = 'side-service'
      this.log = (...args: LogArgs) => {
        this.logger?.log(...args)
      }
      this.error = (...args: LogArgs) => {
        if (args[0] instanceof Error) {
          this.logger?.error(...args)
        } else {
          this.logger?.error({}, ...args)
        }
      }
      this.debug = (...args: LogArgs) => {
        this.logger?.debug(...args)
      }
    },
  }
}

export const API_LEVEL = __API_LEVEL__

loggerPlugin.pluginId = 'zml.logger'
