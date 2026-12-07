import { moduleService } from './module-scope.ts'

export const { BgService, plugin: pagePlugin } = moduleService('page')
export const API_LEVEL = __API_LEVEL__
