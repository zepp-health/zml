import { phoneFileSource, readSelection, selectionKey } from '../shared/phone-file'

AppSettingsPage({
  build({ settingsStorage }) {
    const selection = readSelection(settingsStorage)
    const id = Date.now() + '-' + Math.floor(Math.random() * 1e9)
    let name

    return Section({}, [
      Text({}, ['保持手机与手表连接，并在手表上打开「ZML 图片传输」。']),
      typeof FileInput === 'function'
        ? FileInput({
            btnText: '选择手机文件',
            params: { source: phoneFileSource, id },
            onChange(file) {
              name = file?.name || '手机文件'
              settingsStorage.setItem(
                selectionKey,
                JSON.stringify({ id, name, status: '正在读取文件…' }),
              )
            },
            onError(error) {
              const current = readSelection(settingsStorage)
              if (name && current?.id !== id) return
              settingsStorage.setItem(
                selectionKey,
                JSON.stringify({
                  id,
                  name: name || '手机文件',
                  status: '选取失败：' + (error?.message || String(error)),
                }),
              )
            },
          })
        : Text({}, ['当前 Zepp 客户端未提供文件选择组件。']),
      Text({}, [
        selection ? selection.name + ' · ' + selection.status : '尚未选择文件',
      ]),
    ])
  },
})
