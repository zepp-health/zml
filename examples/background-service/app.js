import { BaseApp } from '@zeppos/zml/base/base-app'
import { appPlugin as globalPlugin } from '@zeppos/zml/3.0/module/global/plugin/app'
import { appPlugin as servicePlugin } from '@zeppos/zml/3.0/module/app-service/plugin/app'
import { appPlugin as disposablePlugin } from '@zeppos/zml/3.0/module/disposable/plugin/app'

BaseApp.use(globalPlugin).use(servicePlugin).use(disposablePlugin)
App(BaseApp())
