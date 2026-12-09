import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'

const host = process.argv[2] || '127.0.0.1'
const port = Number(process.argv[3] || 8787)
const prefix = '/' + randomBytes(12).toString('hex')
const demoId = '9001000843'
let approved = false

function reply(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(body))
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const route = url.pathname.slice(prefix.length)
  if (!url.pathname.startsWith(prefix + '/')) return reply(response, 404, {})

  if (request.method === 'GET' && route === '/api/v3/status') {
    if (url.searchParams.get('test') !== 'true' || url.searchParams.get('appid') !== demoId)
      return reply(response, 403, {})
    console.log('KPay test status:', approved ? 'licensed' : 'unlicensed')
    return reply(response, 200, approved
      ? { status: 'licensed', validityPeriodInDays: 1 }
      : { status: 'unlicensed', paymentCode: '002345', recheckTimeInSeconds: 3 })
  }

  if (request.method !== 'POST' || !['/hr', '/pos'].includes(route))
    return reply(response, 404, {})

  let bytes = 0
  const chunks = []
  try {
    for await (const chunk of request) {
      bytes += chunk.length
      if (bytes <= 4096) chunks.push(chunk)
    }
  } catch {
    return // The peer closed the upload before sending a complete body.
  }
  if (bytes > 4096) return reply(response, 413, {})

  let sample
  try {
    sample = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    return reply(response, 400, {})
  }
  const valid = route === '/hr'
    ? Number.isFinite(sample?.hr) && sample.hr > 0
    : Number.isFinite(sample?.lat) && Math.abs(sample.lat) <= 90 &&
      Number.isFinite(sample?.long) && Math.abs(sample.long) <= 180
  console.log('POST', route, valid ? 'valid sample' : 'invalid sample')
  reply(response, valid ? 200 : 422, { ok: valid })
})

createInterface({ input: process.stdin }).on('line', (line) => {
  if (line.trim() === 'approve') {
    approved = true
    console.log('KPay test authorization enabled')
  }
})
server.listen(port, host, () => console.log('Test base URL:', `http://${host}:${server.address().port}${prefix}`))
