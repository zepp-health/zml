// Type-check with: tsc --strict --noEmit --target es2022 --module nodenext test/api.types.mts
import { BasePage } from '@zeppos/zml/base-page'
import { dp, sp } from '@zeppos/zml/metrics'

BasePage({
  onInit() {
    // httpRequest's generic types the response body.
    this.httpRequest<{ text: string }>({
      method: 'get',
      url: 'https://example.com',
    }).then((result) => {
      const text: string = result.body.text
      void text
      // @ts-expect-error unknown body field
      void result.body.missing
    })
    // Without a generic the body stays permissive.
    this.httpRequest({ method: 'get', url: 'https://example.com' }).then(
      (result) => void result.body,
    )
  },
})

// dp/sp produce dimension objects that coerce to a number at runtime.
const asNumber: number = Number(dp(12))
const asString: string = String(sp(20))
void [asNumber, asString]
