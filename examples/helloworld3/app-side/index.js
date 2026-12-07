import { BaseSideService } from '@zeppos/zml/base-side'
import { fileDownloadModule } from './file-download-module'
import { fileTransferModule } from './file-transfer-module'
import { fetchModule } from './fetch-module'
import { settingsModule } from './settings-module'
import { imageConvertModule } from './image-convert-module'

async function cancelTasks(service, tasks) {
  await Promise.all(
    tasks.splice(0).map(async (task) => {
      try {
        await task.cancel()
      } catch (error) {
        service.error('Task cancellation failed: %s', error.message)
      }
    }),
  )
}

function replaceTasks(service, key, ...start) {
  const previous = service[key]
  const group = { tasks: [] }
  service[key] = group
  group.ready = (async () => {
    if (previous) {
      await previous.ready
      await cancelTasks(service, previous.tasks)
    }
    if (service[key] !== group) return
    try {
      for (const createTask of start) group.tasks.push(createTask.call(service))
    } catch (error) {
      service.error('Cannot start task: %s', error.message)
      await cancelTasks(service, group.tasks)
    }
  })()
  return group.ready
}

AppSideService(
  BaseSideService({
    ...settingsModule,
    ...fetchModule,
    ...fileDownloadModule,
    ...imageConvertModule,
    ...fileTransferModule,
    onInit() {
      this.log('app side service invoke onInit')
    },
    onRun() {
      this.log('app side service invoke onRun')
    },
    onDestroy() {
      void replaceTasks(this, 'downloadTasks')
      void replaceTasks(this, 'transferTasks')
      this.log('app side service invoke onDestroy')
    },
    onReceivedFile(file) {
      this.log('received file:=> %j', file)
    },
    onRequest(req, res) {
      const [module, action] = req.method.split('.')

      switch (action) {
        case 'read': {
          this.testGetHtml2().then(
            (result) => {
              res(null, {
                status: 'success',
                data: result,
              })
            },
            (e) => {
              res(e)
            },
          )
          break
        }
        default: {
          res({
            status: 'error',
            message: 'unknown action',
          })
        }
      }
    },
    onSettingsChange({ key, newValue, oldValue }) {
      this.log(key, newValue, oldValue)
      this.log(
        'app side service invoke onSettingsChange',
        key,
        newValue,
        oldValue,
      )
      switch (key) {
        case 'data:clear': {
          this.settings.clear()
          break
        }
        case 'downloadFile:start': {
          return replaceTasks(this, 'downloadTasks', this.testDownloadFile1, this.testDownloadFile2)
        }
        case 'downloadFile:stop': {
          return replaceTasks(this, 'downloadTasks')
        }
        case 'convertImage:start': {
          return Promise.all([this.testConvertImage1(), this.testConvertImage2()])
            .catch((error) => this.error('Image conversion failed: %s', error.message))
        }
        case 'sideTransfer:start': {
          return replaceTasks(this, 'transferTasks', this.testTransferFile1, this.testTransferFile2)
        }
        case 'sideTransfer:stop': {
          return replaceTasks(this, 'transferTasks')
        }
        default: {
          this.error('not implemented', key, newValue, oldValue)
        }
      }
    },
  }),
)
