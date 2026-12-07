import { moduleService } from './module-scope.ts'

export const { BgService, plugin: appServicePlugin } = moduleService('service')
export const API_LEVEL = __API_LEVEL__
