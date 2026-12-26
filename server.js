import http from 'node:http'
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import {
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomUUID,
} from 'node:crypto'
import {
  start,
  turn,
  complete,
  takeover,
  add,
  tick,
  event,
  valid,
  incentives,
} from './engine.js'
import { TMS, Sim } from './tms.js'
import { demo } from './seed.js'
import { say } from './language.js'
const env = process.env,
  host = env.HOST || '127.0.0.1',
  port = Number(env.PORT || 4317)
const dir = env.DATA_DIR || (env.DATA_SECRET ? 'data/secured' : 'data'),
  live = env.TMS_API_KEY,
  enabled = env.EVAL_ENABLED === 'true'
if (
  (host !== '127.0.0.1' || live || enabled) &&
  (!env.OPS_PASSWORD ||
    env.OPS_PASSWORD.length < 14 ||
    !(env.DATA_SECRET?.length >= 32))
)
  throw Error('Set OPS_PASSWORD (14+) and DATA_SECRET (32+)')
mkdirSync(dir, { recursive: true, mode: 0o700 })
if (!env.DATA_SECRET && !existsSync(dir + '/local.key'))
  writeFileSync(dir + '/local.key', randomBytes(32), { mode: 0o600 })
const secret = createHash('sha256')
  .update(env.DATA_SECRET || readFileSync(dir + '/local.key'))
  .digest()
const hash = (x) => createHmac('sha256', secret).update(x).digest('hex')
function pack(obj) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', secret, iv)
  const body = Buffer.concat([
    cipher.update(JSON.stringify(obj)),
    cipher.final(),
  ])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}
function unpack(buf) {
  const b = Buffer.from(buf),
    d = createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]))
}
const db = new DatabaseSync(dir + '/relay.sqlite')
db.exec(
  'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,tenant TEXT,ref TEXT UNIQUE,body BLOB); CREATE TABLE IF NOT EXISTS blocks(ref TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS tenants(id TEXT PRIMARY KEY,body BLOB,expires INTEGER)',
)
const sql = (q) => db.prepare(q)
const save = (c) =>
  sql(
    'INSERT INTO chats VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
  ).run(c.id, c.tenant, hash(c.tenant + ':' + c.ndr), pack(c))
const get = (id) => {
  const row = sql('SELECT body FROM chats WHERE id=?').get(id)
  if (!row) fail(404)
  return unpack(row.body)
}
const all = (t) =>
  sql('SELECT body FROM chats WHERE tenant=?')
    .all(t)
    .map((x) => unpack(x.body))
const blocked = (c) =>
  c.contact && !!sql('SELECT 1 FROM blocks WHERE ref=?').get(c.contact)
const clients = new Map([['demo', new Sim()]])
const publicDemo = env.PUBLIC_DEMO === 'true'
const main = live ? hash(live) : 'demo'
if (live) clients.set(main, new TMS(live))
if (!all('demo').length) {
  if (env.IMPORT_PILOT === 'true') {
    const src = readFileSync(
      (env.PILOT_DIR || '../pilot') + '/ndr_events.jsonl',
      'utf8',
    )
    db.exec('BEGIN')
    for (const row of src.trim().split('\n')) ingest(JSON.parse(row), 'demo')
    db.exec('COMMIT')
  } else await demo(Date.now(), clients.get('demo'), save)
}
const locks = new Map()
async function locked(id, fn) {
  const prior = locks.get(id) || Promise.resolve()
  const p = prior.catch(() => {}).then(fn)
  locks.set(id, p)
  try {
    return await p
  } finally {
    if (locks.get(id) === p) locks.delete(id)
  }
}
function fail(status) {
  throw Object.assign(Error('Request failed'), { status })
}
function ingest(n, t) {
  if (!n.awb || !n.reason_code) fail(502)
  const ref = hash(t + ':' + (n.ndr_id || n.awb))
  const old = sql('SELECT id FROM chats WHERE ref=?').get(ref)
  if (old) return get(old.id)
  const c = start(n, Date.now(), t)
  c.contact = hash(t + ':' + (n.customer?.phone || c.awb))
  if (blocked(c)) {
    c.stopped = true
    c.messages = []
    c.state = 'stopped'
    delete c.sent
  }
  save(c)
  return c
}
async function flush(c) {
  const op = c.op
  if (!op) return
  if (
    (blocked(c) && op.action !== 'opt_out') ||
    (op.action === 'reattempt' && !valid(Date.now()).includes(op.body.date))
  ) {
    c.state = 'review'
    op.review = true
    event(c, 'Stopped for review', Date.now())
    save(c)
    return
  }
  op.attempts++
  save(c)
  try {
    await clients.get(c.tenant).write(c.awb, op)
    if (blocked(c)) c.stopped = true
    complete(c, Date.now())
  } catch (e) {
    op.review = !!e.status || op.attempts >= 4
    op.retry = Date.now() + 60000 * op.attempts
    c.state = op.review ? 'review' : 'pending'
    event(
      c,
      e.status ? 'TMS rejected · ' + e.status : 'Awaiting TMS verification',
      Date.now(),
    )
    if (!c.stopped && op.attempts === 1)
      add(c, 'bot', say(c, 'human'), Date.now())
  }
  save(c)
}
async function receive(c, text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 1500) fail(400)
  if (blocked(c) || c.stopped) return []
  if (
    c.tenant.startsWith('guest:') &&
    c.messages.length >= 150 &&
    !/^stop$/i.test(text.trim())
  )
    fail(429)
  const count = c.messages.length
  const priorOp = c.op?.id
  try {
    await turn(c, text, Date.now(), (p) => clients.get(c.tenant).pin(p))
  } catch {
    add(c, 'bot', say(c, 'human'), Date.now())
    takeover(c, Date.now())
  }
  if (c.stopped && c.contact) {
    db.exec('BEGIN')
    try {
      sql('INSERT OR IGNORE INTO blocks VALUES(?)').run(c.contact)
      save(c)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  } else save(c)
  if (c.op && c.op.id !== priorOp) await flush(c)
  return c.messages
    .slice(count)
    .filter((m) => m.role !== 'customer')
    .map(({ text }) => ({ text }))
}
const minute = 60000
const delay = Number(env.REMINDER_MINUTES || 30) * minute,
  grace = Number(env.HANDOFF_MINUTES || 30) * minute
for (const x of sql('SELECT * FROM tenants WHERE expires>?').all(Date.now()))
  if (!clients.has(x.id)) clients.set(x.id, new TMS(unpack(x.body)))
// A separate synthetic workspace for each browser. Never copy live data.
db.exec(
  'CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY,expires INTEGER)',
)
for (const { id } of sql('SELECT id FROM guests WHERE expires>?').all(
  Date.now(),
))
  clients.set(id, new Sim())
async function guestSession(req, res) {
  const cookie = req.headers.cookie?.match(
    /(?:^|; *)relay_guest=([a-f0-9-]{36})(?:;|$)/,
  )?.[1]
  const prior = cookie && 'guest:' + hash(cookie)
  if (prior && clients.has(prior)) return prior
  if (sql('SELECT count(*) n FROM guests').get().n >= 150) fail(429)
  const token = randomUUID(),
    id = 'guest:' + hash(token)
  const sim = new Sim()
  const rows = []
  await demo(Date.now(), sim, (c) =>
    rows.push({ ...c, id: randomUUID(), tenant: id }),
  )
  db.exec('BEGIN')
  try {
    sql('INSERT INTO guests VALUES (?,?)').run(id, Date.now() + 86400000)
    rows.forEach(save)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  clients.set(id, sim)
  res.setHeader(
    'Set-Cookie',
    'relay_guest=' +
      token +
      '; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400; Secure',
  )
  return id
}
function cleanup() {
  for (const { id } of sql('SELECT id FROM guests WHERE expires<=?').all(
    Date.now(),
  )) {
    clients.delete(id)
    sql('DELETE FROM chats WHERE tenant=?').run(id)
    sql('DELETE FROM guests WHERE id=?').run(id)
  }
  for (const { id } of sql('SELECT id FROM tenants WHERE expires<=?').all(
    Date.now(),
  )) {
    if (id !== main) {
      clients.delete(id)
      sql('DELETE FROM chats WHERE tenant=?').run(id)
    }
    sql('DELETE FROM tenants WHERE id=?').run(id)
  }
}
function worker() {
  cleanup()
  for (const t of clients.keys())
    for (const c of all(t)) {
      if (locks.has(c.id) || (c.finished && !c.op)) continue
      if (c.op) {
        if (!c.op.review && (!c.op.retry || c.op.retry <= Date.now()))
          locked(c.id, () => flush(c)).catch(() => {})
        continue
      }
      if (blocked(c) || c.owner || c.inbound || Date.now() - c.created < delay)
        continue
      const count = c.timeline.length
      tick(c, Date.now(), delay, grace)
      if (c.timeline.length !== count) save(c)
    }
}
setInterval(worker, 10000).unref()
let sync = live ? 'Starting' : 'Simulation'
async function poll() {
  let page = 1
  const seen = new Set()
  try {
    while (page && !seen.has(page)) {
      seen.add(page)
      const { rows, next } = await clients
        .get(main)
        .list('status=open&per_page=50&page=' + encodeURIComponent(page), true)
      for (const n of rows) ingest(n, main)
      page = next
    }
    sync = 'Synced ' + new Date().toISOString()
  } catch {
    sync = 'Sync failed. Retrying in 5 min'
  }
  setTimeout(poll, 300000).unref()
}
if (live) poll()
function view(c) {
  const {
    id,
    brand,
    awb,
    lang,
    city,
    amount,
    reason,
    attempt,
    state,
    updated,
    created,
    failed,
    owner,
    finished,
    outcome,
    inbound,
    sent,
  } = c
  return {
    id,
    brand,
    awb,
    lang,
    city,
    amount,
    reason,
    attempt,
    state: state === 'review' ? state : blocked(c) ? 'stopped' : state,
    updated,
    created,
    failed,
    owner,
    finished,
    outcome,
    inbound,
    sent,
  }
}
const files = {
  '/': 'index.html',
  '/app.js': 'app.js',
  '/style.css': 'style.css',
}
export const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  )
  const json = (x, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(x))
  }
  try {
    if (
      !env.OPS_PASSWORD &&
      !['127.0.0.1', 'localhost'].includes(req.headers.host?.split(':')[0])
    )
      fail(403)
    const url = new URL(req.url, 'http://localhost'),
      p = url.pathname,
      post = req.method === 'POST'
    if (!post && req.method !== 'GET') fail(405)
    if (Object.hasOwn(files, p)) {
      res.setHeader(
        'Content-Type',
        {
          '/': 'text/html',
          '/app.js': 'text/javascript',
          '/style.css': 'text/css',
        }[p] + '; charset=utf-8',
      )
      return res.end(readFileSync('public/' + files[p]))
    }
    if (p === '/health') return json({ ok: true, evaluation: enabled })
    let body = {}
    if (post) {
      if (!req.headers['content-type']?.startsWith('application/json'))
        fail(415)
      let s = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        s += part
        if (s.length > 8192) fail(413)
      }
      try {
        body = JSON.parse(s)
      } catch {
        fail(400)
      }
    }
    if (enabled && post && p.startsWith('/api/eval/')) {
      if (p === '/api/eval/conversations') {
        const { awb, tms_api_key: key } = body
        if (
          !/^[\w-]{1,100}$/.test(awb || '') ||
          typeof key !== 'string' ||
          !key.trim() ||
          key.length > 1024 ||
          /[\r\n]/.test(key)
        )
          fail(400)
        const t = hash(key)
        if (!clients.has(t) && clients.size > 100) fail(429)
        if (!clients.has(t)) clients.set(t, new TMS(key))
        let n
        try {
          n = await clients.get(t).lookup(awb)
        } catch (e) {
          if (t !== main && !sql('SELECT id FROM tenants WHERE id=?').get(t))
            clients.delete(t)
          throw e
        }
        sql('INSERT OR REPLACE INTO tenants VALUES(?,?,?)').run(
          t,
          pack(key),
          Date.now() + 86400000,
        )
        const c = ingest(n, t)
        return json({
          conversation_id: c.id,
          messages:
            blocked(c) || c.stopped
              ? []
              : c.messages.slice(0, 1).map(({ text }) => ({ text })),
        })
      }
      const m = p.match(/^\/api\/eval\/conversations\/([\w-]+)\/messages$/)
      if (!m) fail(404)
      return json(
        await locked(m[1], async () => {
          const c = get(m[1])
          if (!sql('SELECT id FROM tenants WHERE id=?').get(c.tenant)) fail(404)
          return { messages: await receive(c, body.text) }
        }),
      )
    }
    const authorized =
      !env.OPS_PASSWORD ||
      hash(req.headers.authorization || '') ===
        hash('Bearer ' + env.OPS_PASSWORD)
    let tenant =
      authorized && url.searchParams.get('mode') === 'live' ? main : 'demo'
    const chat = p.match(/^\/api\/chat\/([\w-]+)$/)
    if (chat)
      return json(
        await locked(chat[1], async () => {
          const c = get(chat[1])
          if (
            ![main, 'demo'].includes(c.tenant) &&
            !c.tenant.startsWith('guest:')
          )
            fail(404)
          if (post) await receive(c, body.text)
          return { brand: c.brand, messages: c.messages, state: view(c).state }
        }),
      )
    if (!authorized) {
      if (!publicDemo || url.searchParams.get('mode') === 'live') fail(401)
      if (!/^\/api\/(queue|new|case\/[a-f0-9-]+)$/.test(p)) fail(404)
      tenant = await guestSession(req, res)
    }
    const simulation = tenant === 'demo' || tenant.startsWith('guest:')

    if (p === '/api/queue' && !post) {
      const rows = all(tenant)
        .map(view)
        .sort((a, b) => b.updated - a.updated)
      return json({
        rows,
        live: authorized && !!live,
        sync: simulation ? 'Simulation' : sync,
        cost: simulation ? null : env.PILOT_COST_INR || null,
        eval: enabled,
      })
    }
    if (p === '/api/new' && post && simulation) {
      if (
        !authorized &&
        sql('SELECT count(*) n FROM chats WHERE tenant=?').get(tenant).n >= 64
      )
        fail(429)
      if (
        ![
          'ADDRESS_ISSUE',
          'CUSTOMER_REFUSED',
          'COD_NOT_READY',
          'CUSTOMER_NOT_REACHABLE',
          'FUTURE_DELIVERY_REQUESTED',
        ].includes(body.reason)
      )
        fail(400)
      const c = start(
        {
          brand: 'Wakefit',
          awb: 'SIM' + Date.now().toString().slice(-9),
          city: 'Bengaluru',
          language: body.lang,
          reason_code: body.reason,
          cod_amount: 799,
        },
        Date.now(),
        tenant,
      )
      save(c)
      return json({ id: c.id })
    }
    const match = p.match(/^\/api\/case\/([\w-]+)$/)
    if (!match) fail(404)
    return json(
      await locked(match[1], async () => {
        const c = get(match[1])
        if (c.tenant !== tenant) fail(404)
        if (post) {
          if (body.action === 'retry' && c.op?.review) {
            c.op.review = false
            event(c, 'Operator retried original operation', Date.now())
            await flush(c)
            return view(c)
          }
          if (c.finished || blocked(c) || c.stopped || c.op) fail(409)
          if (body.action === 'take') takeover(c, Date.now())
          else if (body.action === 'release' && c.owner) {
            c.owner = false
            c.state = 'waiting'
            event(c, 'Automation resumed', Date.now())
          } else if (
            body.action === 'send' &&
            c.owner &&
            typeof body.text === 'string' &&
            body.text.trim() &&
            body.text.length < 1501 &&
            !incentives.test(body.text)
          ) {
            add(c, 'operator', body.text, Date.now())
          } else fail(400)
          save(c)
        }
        return {
          ...view(c),
          messages: c.messages,
          timeline: c.timeline,
          proposal: c.proposal?.action,
          operation: c.op?.action,
        }
      }),
    )
  } catch (e) {
    json(
      {
        error:
          {
            401: 'Sign in required',
            404: 'Not found',
            400: 'Check the message or request',
            409: 'Case changed',
            429: 'Too many requests',
          }[e.status] || 'Service unavailable',
      },
      e.status || 502,
    )
  }
})
server.listen(port, host, () =>
  console.log('Relay running at http://' + host + ':' + port),
)
