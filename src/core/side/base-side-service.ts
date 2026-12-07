import { merge } from '../common/merge.ts'
import {
  pluginService,
  installLifecycle,
  type PluginServiceHost,
} from '../common/plugin-service.ts'
import { loggerPlugin, type SideLogger } from './logger/logger-plugin.ts'
import { settingsPlugin } from './settings/settings-plugin.ts'
import type { SettingsLib } from './settings/side-settings.ts'

type SideServiceState = Record<string, unknown>
type SideServiceEvent = {
  method?: string | undefined
  params?: Record<string, unknown> | string | undefined
  filePath?: string | undefined
  key?: string | null | undefined
  [key: string]: unknown
}
type SideServiceReply = (
  error: unknown,
  data?: unknown,
  opts?: { dataType?: 'bin' | 'text' | 'json' | 'empty' },
) => unknown

type SideServiceLifecycle = (
  this: SideServiceInstance,
  ...args: unknown[]
) => void
type SideServiceHandler = (
  this: SideServiceInstance,
  event: SideServiceEvent,
) => void

interface SideServiceOptions {
  state?: SideServiceState | undefined
  onInit?: SideServiceLifecycle | undefined
  onRun?: SideServiceLifecycle | undefined
  onDestroy?: SideServiceLifecycle | undefined
  onInputFile?: SideServiceHandler | undefined
  onReceivedFile?:
    | ((this: SideServiceInstance, file: unknown) => void)
    | undefined
  onSettingsChange?: SideServiceHandler | undefined
  [key: string]: unknown
}

interface SideServiceInstance extends SideServiceOptions {
  settings?: SettingsLib | undefined
  logger?: SideLogger | undefined
  log?: ((...args: unknown[]) => void) | undefined
  error?: ((...args: unknown[]) => void) | undefined
  debug?: ((...args: unknown[]) => void) | undefined
  [key: string]: unknown
}

type SideServiceConstructor = ((
  options?: SideServiceOptions,
) => SideServiceInstance) &
  PluginServiceHost

interface SidePlugin {
  onInit?: ((...args: unknown[]) => void) | undefined
  onRun?: ((...args: unknown[]) => void) | undefined
  onDestroy?: ((...args: unknown[]) => void) | undefined
  onInputFile?: ((event: SideServiceEvent) => void) | undefined
  onReceivedFile?: ((file: unknown) => void) | undefined
  onSettingsChange?: ((event: SideServiceEvent) => void) | undefined
  onCall?: ((data: unknown) => unknown) | undefined
  onRequest?:
    | ((req: SideServiceEvent, res: SideServiceReply) => unknown)
    | undefined
  sendFile?:
    | ((path: string, opts?: Record<string, unknown>) => unknown)
    | undefined
  download?:
    | ((url: string, opts?: Record<string, string>) => unknown)
    | undefined
  fetch?: ((opt: Record<string, unknown>) => Promise<Response>) | undefined
  call?: ((data: unknown) => Promise<unknown>) | undefined
  request?:
    | ((data: unknown, opts?: Record<string, unknown>) => Promise<unknown>)
    | undefined
  log?: ((...args: unknown[]) => void) | undefined
  error?: ((...args: unknown[]) => void) | undefined
  debug?: ((...args: unknown[]) => void) | undefined
  _releaseInputFile?: (() => void) | null | undefined
  _releaseFileTransfer?: (() => void) | null | undefined
  _releaseSettings?: (() => void) | null | undefined
  [key: string]: unknown
}

function BaseSideService({
  state = {},
  onInit,
  onRun,
  onDestroy,
  ...other
}: SideServiceOptions = {}): SideServiceInstance {
  const options: SideServiceInstance = { state, ...other }
  return installLifecycle(Service, options, 'onInit', {
    onInit,
    onRun,
    onDestroy,
  })
}

const Service: SideServiceConstructor = merge(BaseSideService, pluginService)

Service.init()
Service.use(loggerPlugin)
Service.use(settingsPlugin)

export { Service as BaseSideService, merge }
export type {
  SideServiceEvent,
  SideServiceInstance,
  SideServiceOptions,
  SidePlugin,
  SideServiceReply,
}
