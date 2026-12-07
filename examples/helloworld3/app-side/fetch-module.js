const logger = Logger.getLogger('test-message-fetch')

export const fetchModule = {
  async onRunFetch() {
    logger.log('fetchTest run')
  },
  async testGetHtml2() {
    const result = await this.fetch({
      method: 'get',
      url: 'https://bible-api.com/john%203:17',
    })

    if (!(result.status >= 200 && result.status < 300))
      throw new Error('HTTP ' + result.status)
    logger.log('test api', result.body)
    return result.body.text
  },
}
