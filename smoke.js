import { TMS } from './tms.js'
const key = process.env.TMS_API_KEY
if (!key) throw Error('Set TMS_API_KEY for the read-only sandbox check')
try {
  const client = new TMS(key)
  const { rows, next } = await client.list('status=open&page=1&per_page=50')
  console.log('Rows', rows.length, 'Next page?', !!next)
  if (!rows[0]?.awb) throw Error('Unexpected response')
  const n = await client.lookup(rows[0].awb)
  const detail = await client.detail(n.awb)
  console.log(
    'Reason:',
    !!n.reason_code,
    'Address:',
    !!n.address?.city,
    'Timeline:',
    Array.isArray(detail.timeline),
  )
  console.log('Test PIN 560038 serviceable:', await client.pin('560038'))
} catch (e) {
  console.error(
    'Sandbox check failed.',
    e.status || 'Check connectivity and response schema.',
  )
  process.exitCode = 1
}
