import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
test('HTTP eval handlers, tenant isolation, concurrent duplicate confirmations and encrypted storage', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-test-'))
  const password = randomUUID(),
    key = randomUUID()
  Object.assign(process.env, {
    PORT: '0',
    HOST: '127.0.0.1',
    DATA_DIR: dir,
    DATA_SECRET: randomUUID(),
    OPS_PASSWORD: password,
    TMS_API_KEY: '',
    EVAL_ENABLED: 'true',
    IMPORT_PILOT: 'false',
    PUBLIC_DEMO: 'true',
  })
  const realFetch = fetch,
    bookings = new Set()
  let writes = 0
  globalThis.fetch = async (url, o) => {
    assert.ok(url.startsWith('https://d2fx6o52qv8n2b.cloudfront.net/v1/'))
    if (url.includes('/ndr?'))
      return Response.json({
        items: [
          {
            awb: 'A1',
            ndr_id: 'N1',
            reason_code: 'CUSTOMER_NOT_REACHABLE',
            address: { city: 'Pune' },
          },
        ],
        next_page: null,
      })
    if (o.method === 'GET') return Response.json({ timeline: [] })
    assert.equal(o.headers.Authorization, 'Bearer ' + key)
    assert.ok(url.endsWith('/reattempt'))
    bookings.add(o.headers['Idempotency-Key'])
    if (++writes === 1) throw Error('response lost after commit')
    return Response.json({ ok: true })
  }
  const { server } = await import('./server.js')
  t.after(() => {
    server.close()
    globalThis.fetch = realFetch
    rmSync(dir, { recursive: true, force: true })
  })
  if (!server.listening) await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  const req = (path, b, auth = '') =>
    realFetch(base + path, {
      method: b ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + auth,
      },
      body: b ? JSON.stringify(b) : undefined,
    })
  assert.equal((await req('queue?mode=live')).status, 401)
  const demoRes = await req('queue')
  const cookie = demoRes.headers.get('set-cookie').split(';')[0]
  const first = (await demoRes.json()).rows[0].id
  const guest = (path) => realFetch(base + path, { headers: { cookie } })
  assert.equal((await guest('case/' + first)).status, 200)
  assert.equal((await req('case/' + first)).status, 404)
  assert.equal((await guest('queue?mode=live')).status, 401)
  const path = 'eval/conversations'
  const create = async (k) =>
    (await req(path, { awb: 'A1', tms_api_key: k })).json()
  const c = await create(key)
  assert.ok(c.conversation_id && c.messages.length === 1)
  assert.equal((await create(key)).conversation_id, c.conversation_id)
  assert.notEqual(
    (await create(randomUUID())).conversation_id,
    c.conversation_id,
  )
  const { valid } = await import('./engine.js')
  const send = async (text) =>
    (await req(path + '/' + c.conversation_id + '/messages', { text })).json()
  assert.match(
    (await send(valid(Date.now())[1] + ' morning')).messages[0].text,
    /confirm/,
  )
  const replies = await Promise.all([send('Yes'), send('Yes')])
  assert.equal(replies.flatMap((x) => x.messages).length, 1)
  assert.equal(writes, 2)
  assert.equal(bookings.size, 1)
  assert.equal((await req('chat/' + c.conversation_id)).status, 404)
  for (const suffix of ['', '-wal'])
    assert.ok(!readFileSync(dir + '/relay.sqlite' + suffix).includes(key))
  const sim = (
    await (
      await req('new', { reason: 'COD_NOT_READY', lang: 'en' }, password)
    ).json()
  ).id
  const op = (action) => req('case/' + sim, { action }, password)
  await op('take')
  const result = await (await req('chat/' + sim, { text: 'Pay online' })).json()
  assert.equal(result.messages.at(-1).role, 'customer')
  await req('chat/' + sim, { text: 'STOP' })
  assert.equal((await op('release')).status, 409)
})
