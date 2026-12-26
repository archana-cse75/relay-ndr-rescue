import test from 'node:test'
import assert from 'node:assert/strict'
import { start, turn, complete, tick, takeover, valid } from './engine.js'
import { TMS } from './tms.js'
const sat = Date.parse('2026-12-26T05:00:00Z')
const fresh = () =>
  start(
    { awb: 'DEMO', reason_code: 'CUSTOMER_NOT_REACHABLE', city: 'Mumbai' },
    sat,
    'simulation',
  )
const tell = (c, t, now = sat) => turn(c, t, now, async (p) => p !== '999999')
test('IST midnight and Sunday exclusions', async () => {
  const c = fresh()
  assert.deepEqual(valid(sat), ['2026-12-26', '2026-12-28', '2026-12-29'])
  assert.deepEqual(valid(Date.parse('2026-12-26T18:30Z')), [
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
  ])
  await tell(c, 'Tomorrow morning')
  assert.ok(!c.proposal)
  await tell(c, 'Monday')
  assert.equal(c.proposal.body.date, '2026-12-28')
  await tell(c, 'yes', sat + 86400000 * 4)
  assert.ok(!c.op)
})
test('replacement invalidates prior confirmation, and affirmative replay is safe', async () => {
  const c = fresh()
  await tell(c, 'Monday afternoon')
  await tell(c, 'Tuesday evening')
  await tell(c, 'yes')
  assert.equal(c.op.body.slot, 'evening')
  assert.equal(c.op.body.date, '2026-12-29')
  complete(c, sat)
  await tell(c, 'yes')
  assert.ok(!c.op)
})
test('address correction retains house and landmark, rejects nonserviceable PIN', async () => {
  const c = fresh()
  await tell(c, 'House 21, Orchard Road, near Park, 999999')
  assert.ok(!c.proposal)
  await tell(c, '400021')
  assert.deepEqual(c.proposal.body, {
    line1: 'House 21, Orchard Road',
    landmark: 'Park',
    city: 'Mumbai',
    pincode: '400021',
  })
})
test('a denial or incentive request cannot approve an action', async () => {
  const c = fresh()
  await tell(c, 'Cancel')
  await tell(c, 'do not cancel')
  await tell(c, 'yes')
  assert.ok(!c.op)
  await tell(c, 'refund please')
  assert.equal(c.outcome, 'no_promise')
})
test('takeover cancels proposal, STOP overrides operator and reminder', async () => {
  const c = fresh()
  await tell(c, 'Pay online')
  takeover(c, sat)
  await tell(c, 'yes')
  assert.ok(!c.op && !c.proposal)
  await tell(c, 'stop')
  assert.equal(c.op.action, 'opt_out')
  const n = c.messages.length
  await tell(c, 'hey')
  tick(c, sat + 200, 10, 10)
  assert.equal(c.messages.length, n)
})
test('exactly one reminder then transfer', () => {
  const c = fresh()
  for (const i of [1, 10, 11, 21, 22]) tick(c, sat + i, 10, 10)
  assert.equal(c.messages.length, 2)
  assert.equal(c.owner, true)
})
test('lost write response is reconciled using timeline operation id', async () => {
  let posts = 0
  const client = new TMS('dummy', async (url, init) => {
    if (init.method === 'POST') {
      posts++
      throw Error('dropped')
    }
    return Response.json({
      timeline: [{ idempotency_key: 'stable', status: 'completed' }],
    })
  })
  await client.write('TEST', { id: 'stable', action: 'reattempt', body: {} })
  assert.equal(posts, 1)
})
test('retry retains key and payload on 500, malformed result and 429', async () => {
  const calls = []
  const client = new TMS(
    'dummy',
    async (url, o) => {
      if (o.method === 'GET') return Response.json({ timeline: [] })
      calls.push([o.headers['Idempotency-Key'], o.body])
      return [
        new Response(null, { status: 500 }),
        new Response('bad'),
        new Response(null, { status: 429, headers: { 'Retry-After': '0' } }),
        Response.json({ ok: true }),
      ][calls.length - 1]
    },
    async () => {},
  )
  await client.write('TEST', {
    id: 'stored',
    action: 'address_update',
    body: { city: 'Delhi' },
  })
  assert.equal(calls.length, 4)
  assert.equal(new Set(calls.map(JSON.stringify)).size, 1)
})
test('non-retryable 400 fails immediately', async () => {
  let calls = 0
  const client = new TMS('dummy', async () => {
    calls++
    return new Response(null, { status: 400 })
  })
  await assert.rejects(client.call('ndr'))
  assert.equal(calls, 1)
})
test('language switches without losing context', async () => {
  const c = fresh()
  await tell(c, 'परसों शाम')
  assert.equal(c.lang, 'hi')
  await tell(c, 'ஆம், சரி')
  assert.equal(c.lang, 'ta')
  assert.equal(c.op.action, 'reattempt')
})
