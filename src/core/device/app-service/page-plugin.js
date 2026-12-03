import { moduleService } from './module-scope.js'

export const { BgService, plugin: pagePlugin } = moduleService('page')
export const API_LEVEL = __API_LEVEL__
