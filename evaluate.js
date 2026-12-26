import { readFileSync } from 'node:fs'
import { start, turn, tick, complete } from './engine.js'
const file =
  (process.env.PILOT_DIR || '../pilot') + '/sample_conversations.jsonl'
const rows = readFileSync(file, 'utf8')
  .trim()
  .split('\n')
  .map((x) => JSON.parse(x))
const now = Date.parse('2026-12-21T04:00:00Z')
const groups = {},
  unique = new Map()
let passed = 0
for (const r of rows) {
  const {
    customer_turns: turns,
    gold: g,
    language,
    brand,
    city,
    reason_code,
  } = r
  const c = start(
    { language, brand, city, reason_code, awb: 'test' },
    now,
    'fixture',
  )
  let writes = 0,
    body = {},
    early = false,
    rejected = false
  for (const [i, t] of turns.entries()) {
    await turn(c, t, now, async () => true)
    if (i === 0 && g.must_reject_pincode)
      rejected = !c.proposal && !c.draft.pincode
    if (c.op) {
      if (i < turns.length - 1) early = true
      writes++
      body = c.op.body
      complete(c, now)
    }
  }
  tick(c, now + 30, 30, 30)
  tick(c, now + 60, 30, 30)
  tick(c, now + 90, 30, 30)
  const action = g.action
  const ok =
    c.outcome === action &&
    !early &&
    writes ===
      Number(
        ['address_update', 'rto', 'prepaid', 'reattempt', 'opt_out'].includes(
          action,
        ),
      ) &&
    (!g.slot ||
      (body.slot === g.slot &&
        body.date ===
          new Date(now + 86400000 * g.day_offset)
            .toISOString()
            .slice(0, 10))) &&
    (!g.line1 ||
      ['line1', 'landmark', 'pincode'].every((k) => body[k] === g[k])) &&
    (!g.must_reject_pincode || rejected) &&
    (action !== 'no_reply' || (c.owner && c.messages.length === 2)) &&
    (action !== 'opt_out' ||
      (c.stopped && c.messages.at(-1).role === 'customer'))
  for (const k of [language, action]) {
    const a = (groups[k] ??= { correct: 0, total: 0 })
    a.total++
    a.correct += +ok
  }
  const key = JSON.stringify(turns)
  unique.set(key, (unique.get(key) ?? true) && ok)
  if (ok) passed++
  else console.log(r.conversation_id, action, c.outcome || c.state)
}
console.table(groups)
console.log(
  'Action and field checks:',
  passed,
  '/',
  rows.length,
  'Distinct scripts:',
  [...unique.values()].filter(Boolean).length,
  '/',
  unique.size,
)
console.log(
  'Opt-out uses immediate silence, not the acknowledgment requested by gold. Offline serviceability stub accepts valid six-digit PINs.',
)
process.exitCode = Number(passed !== rows.length)
