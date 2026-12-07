AppSettingsPage({
  build({ settingsStorage }) {
    return Section({}, [
      Text({}, ['Request to device / Notify to phone']),
      View(
        { style: { marginTop: '10px' } },
        [
          Button({
            label: 'Request to device',
            color: 'primary',
            onClick: () =>
              settingsStorage.setItem('ble:request', Date.now()),
          }),
        ],
      ),
      View(
        { style: { marginTop: '10px' } },
        [
          Button({
            label: 'Notify to phone',
            color: 'primary',
            onClick: () =>
              settingsStorage.setItem('ble:notify', Date.now()),
          }),
        ],
      ),
    ])
  },
})
