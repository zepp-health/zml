// Type-check with: tsc --strict --noEmit --target es2022 --module nodenext --moduleResolution nodenext test/file-pipeline.types.mts
import { BaseApp } from '@zeppos/zml/base-app'
import { BasePage } from '@zeppos/zml/base-page'
import { BaseSideService } from '@zeppos/zml/base-side'
import { pagePlugin } from '@zeppos/zml/file-pipeline/page'
import { sidePlugin } from '@zeppos/zml/file-pipeline/side'

BasePage({
  onInit() {
    // @ts-expect-error The file pipeline may be absent.
    void this.downloadFile('https://example.com/image.png')
  },
})

// @ts-expect-error file-pipeline pagePlugin cannot be registered on BaseApp
BaseApp.use(pagePlugin)
// @ts-expect-error file-pipeline pagePlugin cannot be registered on BaseSideService
BaseSideService.use(pagePlugin)
// @ts-expect-error file-pipeline sidePlugin cannot be registered on BasePage
BasePage.use(sidePlugin)

BaseSideService.use(sidePlugin)
BasePage.use(pagePlugin)
BasePage({
  state: { url: 'https://example.com/image.png' },
  loadImage(): Promise<string> {
    if (!this.downloadFile) throw new Error('Missing file-pipeline page plugin')
    // @ts-expect-error Conversion requires a boolean.
    void this.downloadFile(this.state.url, { convertImage: 'yes' })
    return this.downloadFile(this.state.url, { convertImage: true })
  },
})
