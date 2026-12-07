// Type-check with: tsc --strict --noEmit --target es2022 --module nodenext test/file-pipeline.types.mts
import { BasePage } from '@zeppos/zml/base-page'
import { pagePlugin } from '@zeppos/zml/file-pipeline/page'

BasePage({
  onInit() {
    // @ts-expect-error The file pipeline may be absent.
    void this.downloadFile('https://example.com/image.png')
  },
})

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
