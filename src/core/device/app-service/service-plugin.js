import { moduleService } from './module-scope.js'

export const { BgService, plugin: appServicePlugin } = moduleService('service')
export const API_LEVEL = __API_LEVEL__
