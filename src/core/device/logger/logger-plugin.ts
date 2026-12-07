import { Logger } from '../../../shared/logger.ts'

interface LoggerHost {
  name?: string
  logger?: ZosLogger
  log?: (...args: unknown[]) => void
  error?: (...args: unknown[]) => void
  debug?: (...args: unknown[]) => void
}

function attachLogger(host: LoggerHost, defaultName: string): void {
  host.logger = Logger!.getLogger(host.name || defaultName)

  host.log = (...args: unknown[]) => {
    host.logger?.log(...args)
  }

  host.error = (...args: unknown[]) => {
    if (args[0] instanceof Error) {
      host.logger?.error(...args)
    } else {
      host.logger?.error({}, ...args)
    }
  }

  host.debug = (...args: unknown[]) => {
    host.logger?.debug(...args)
  }
}

export function loggerPlugin() {
  return {
    onInit(this: LoggerHost) {
      attachLogger(this, 'Page')
    },
    onCreate(this: LoggerHost) {
      attachLogger(this, 'app.js')
    },
  }
}

export const API_LEVEL = __API_LEVEL__

loggerPlugin.pluginId = 'zml.logger'
