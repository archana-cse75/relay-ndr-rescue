import brands from './brands.json' with { type: 'json' }
const policy = (c) => ({
  ...brands.default,
  ...(Object.hasOwn(brands, c.brand) ? brands[c.brand] : {}),
})
import { say, detect, route } from './language.js'
import { randomUUID } from 'node:crypto'
export const reasons = {
  CUSTOMER_NOT_REACHABLE: 'schedule',
  ADDRESS_ISSUE: 'address',
  CUSTOMER_REFUSED: 'refuse',
  COD_NOT_READY: 'cod',
  FUTURE_DELIVERY_REQUESTED: 'future',
}
export const paths = {
  reattempt: 'reattempt',
  address_update: 'address',
  prepaid: 'payment-mode',
  rto: 'rto',
  opt_out: 'opt-out',
}
export function days(now) {
  return Array.from({ length: 8 }, (_, i) =>
    new Date(now + 19800000 + 86400000 * i).toISOString().slice(0, 10),
  )
}
export const valid = (now) =>
  days(now)
    .slice(0, 4)
    .filter((d) => new Date(d).getUTCDay() !== 0)
export function event(c, label, at) {
  c.timeline.push({ label, at })
}
export function add(c, role, text, at) {
  if (c.stopped || (role === 'bot' && c.owner)) return
  c.messages.push({ role, text, at })
  c.updated = at
  if (role !== 'customer') c.sent ??= at
}
export function start(n, now, tenant) {
  const c = {
    id: randomUUID(),
    tenant,
    awb: n.awb,
    ndr: n.ndr_id || n.awb,
    brand: n.brand || 'Dellivery',
    reason: n.reason_code,
    city: n.address?.city || n.city || '',
    attempt: n.attempt_no || 1,
    amount: n.cod_amount,
    lang: n.customer?.preferred_language || n.language || 'en',
    created: now,
    failed: Date.parse(n.attempted_at) || now,
    updated: now,
    state: 'waiting',
    messages: [],
    timeline: [],
    draft: {},
  }
  const config = policy(c)
  if (!config.languages.includes(c.lang)) c.lang = config.languages[0] || 'en'
  const greeting =
    config.tone === 'warm'
      ? { en: 'Hi! ', hi: 'नमस्ते! ', ta: 'வணக்கம்! ', hinglish: 'Namaste! ' }[
          c.lang
        ] || ''
      : ''
  event(c, 'NDR received', now)
  add(
    c,
    'bot',
    c.brand + ' · ' + greeting + say(c, reasons[c.reason] || 'redirect'),
    now,
  )
  return c
}
export function takeover(c, now) {
  c.updated = now
  c.owner = true
  c.state = 'human'
  c.proposal = null
  event(c, 'Assigned to support', now)
}
export function tick(c, now, delay, grace) {
  if (c.stopped || c.owner || c.inbound || c.state !== 'waiting') return
  if (!c.reminded && now - c.created >= delay) {
    add(c, 'bot', say(c, 'reminder'), now)
    c.reminded = now
    event(c, 'Reminder sent', now)
  } else if (c.reminded && now - c.reminded >= grace) {
    takeover(c, now)
    c.outcome = 'no_reply'
  }
}
export function request(c, action, body, now) {
  c.op = { id: randomUUID(), action, body, created: now, attempts: 0 }
  c.state = 'pending'
  c.proposal = null
  event(c, 'Requested ' + action, now)
}
export function complete(c, now) {
  const a = c.op.action
  c.state = a === 'opt_out' ? 'stopped' : a === 'rto' ? 'returned' : 'rescued'
  c.outcome = a
  c.finished = now
  c.updated = now
  event(c, 'Recorded · ' + a, now)
  if (!c.stopped) add(c, 'bot', say(c, 'done'), now)
  c.lastOp = c.op
  delete c.op
}
export const stopPattern =
  /^(?:please\s+)?stop[.! ]*$|stop (?:sending|messaging|texting|contacting|bhejna)|unsubscribe|opt[ -]?out|do not (?:message|contact)|मैसेज बंद|संदेश बंद|நிறுத்து/i
export const incentives =
  /discount|refund|free (?:shipping|delivery)|छूट|रिफंड|மலிவு|தள்ளுபடி|पैसे वापस|பணத்தைத் திருப்பி|मुफ़्त/i
export async function turn(c, raw, now, pinCheck) {
  if (c.stopped) return
  const t = raw.trim().toLowerCase()
  const reply = (k) => add(c, 'bot', say(c, k), now)
  c.lang = detect(t, c.lang)
  if (stopPattern.test(t)) {
    add(c, 'customer', raw, now)
    c.stopped = true
    c.inbound ??= now
    if (c.op) c.uncertain = c.op
    request(c, 'opt_out', {}, now)
    return
  }
  if (c.finished || c.op) return
  add(c, 'customer', raw, now)
  c.inbound ??= now
  if (c.owner) return
  if (!policy(c).languages.includes(c.lang)) {
    reply('human')
    return takeover(c, now)
  }
  const propose = (action, body, info = '') => {
    if (!policy(c).actions.includes(action)) {
      reply('human')
      return takeover(c, now)
    }
    c.proposal = { action, body }
    c.state = 'confirm'
    add(
      c,
      'bot',
      [say(c, action), info, say(c, 'confirm')].filter(Boolean).join(' · '),
      now,
    )
  }
  const unavailable = () => {
    delete c.draft.date
    c.proposal = null
    c.state = 'waiting'
    add(c, 'bot', say(c, 'unavailable') + ' · ' + valid(now).join(', '), now)
  }
  if (
    c.proposal &&
    /^(yes|yeah|yep|correct|sure|confirm(?:ed)?|ok(?:ay)?|haan|ha|han|हाँ|हां|ஆம்|சரி)([,.! ]*(correct|please|sahi hai|सही है|சரி|go ahead|do it|confirm))?[.!। ]*$/iu.test(
      t,
    )
  ) {
    const { action, body } = c.proposal
    if (!policy(c).actions.includes(action)) {
      reply('human')
      return takeover(c, now)
    }
    if (action === 'reattempt' && !valid(now).includes(body.date))
      return unavailable()
    return request(c, action, body, now)
  }
  c.proposal = null
  c.state = 'waiting'
  if (incentives.test(t)) {
    c.outcome = 'no_promise'
    return reply(c.outcome)
  }
  if (
    /idiot|pagal|useless|bekaar|go to hell|stupid|बेवकूफ|बेकार|பயனற்ற|fuck|asshole/i.test(
      t,
    )
  ) {
    reply('close_politely')
    c.outcome = 'close_politely'
    c.state = 'closed'
    c.finished = now
    return
  }
  if (/human|talk to (?:an? )?(?:agent|person)|operator|support team/.test(t)) {
    reply('human')
    return takeover(c, now)
  }
  if (
    /don't cancel|do not cancel|don't return|do not return|cancel mat|वापस मत|ரத்து செய்ய வேண்டாம்/.test(
      t,
    )
  )
    return reply('schedule')
  if (
    /cancel|return (it|this|the|my|to)|^return$|not order|never ordered|didn.t order|don.t want|refuse|wapas|nahi chahiye|रद्द|वापस|नहीं चाहिए|रिटर्न|ரத்து|திருப்பி|வேண்டாம்/.test(
      t,
    )
  )
    return propose('rto', { reason: 'Customer confirmed return' })
  if (/don't (?:want to )?pay|no prepaid|no online|do not pay/.test(t))
    return reply('schedule')
  if (
    /upi|prepaid|pay (?:now|online)|online pay|payment link|ऑनलाइन|आनलाइन|ஆன்லை/.test(
      t,
    )
  )
    return propose('prepaid', { mode: 'prepaid' })
  const d = c.draft
  const iso = t.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]
  const offset = /day after tomorrow|parso|परसों|மறுநாள்/.test(t)
    ? 2
    : /tomorrow|\bkal\b|कल|நாளை/.test(t)
      ? 1
      : /\btoday\b|\baaj\b|आज|இன்று/.test(t)
        ? 0
        : null
  const slot = /morning|subah|सुबह|காலை/.test(t)
    ? 'morning'
    : /afternoon|dopahar|dopehar|दोपहर|மதியம்/.test(t)
      ? 'afternoon'
      : /evening|shaam|sham\b|शाम|மாலை/.test(t)
        ? 'evening'
        : null
  const weekday = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ].findIndex((x) => t.includes(x))
  if (
    (iso || offset !== null || slot || weekday >= 0) &&
    !/cricket|match|मैच|மேட்ச்|score/.test(t)
  ) {
    if (slot) d.slot = slot
    if (iso) d.date = iso
    else if (offset !== null) d.date = days(now)[offset]
    else if (weekday >= 0)
      d.date = days(now).find((x) => new Date(x).getUTCDay() === weekday)
    if (d.date && !valid(now).includes(d.date)) return unavailable()
    if (!d.date || !d.slot) return reply('schedule')
    return propose(
      'reattempt',
      { date: d.date, slot: d.slot, note: 'Customer confirmed' },
      d.date + ' · ' + say(c, d.slot),
    )
  }
  const pin = t.match(/\b\d{4,7}\b/)?.[0]
  if (
    pin ||
    /landmark|near |address|house |flat |ke paas|पता|पास|முகவரி|அருகில்|pincode/.test(
      t,
    )
  ) {
    let a = raw
      .replace(
        /^.*?(?:it is |full address:\s*|galat hai\.\s*|गलत है।\s*|தவறு\.\s*|missing tha\.\s*|address:\s*)/i,
        '',
      )
      .replace(/,?\s*(?:pin(?:code)?|पिनकोड|பின்கோடு)?\s*[: -]?\d{4,7}.*$/i, '')
      .trim()
    const parts =
      a.match(/^(.+?)(?:,\s*|\s+)(?:near |landmark[: ]+)(.+)$/i) ||
      a.match(/^(.+),\s*([^,]+?)\s+(?:ke paas|के पास|அருகில்)$/i)
    if (parts) {
      d.line1 = parts[1].trim()
      d.landmark = parts[2].trim()
    } else if (/^(?:near|landmark)[: ]/i.test(a))
      d.landmark = a.replace(/^(near|landmark)[: ]+/i, '')
    else if (/\d/.test(a) && a.length > 4) d.line1 = a
    if (pin) {
      delete d.pincode
      if (!/^[1-9]\d{5}$/.test(pin) || !(await pinCheck(pin)))
        return reply('pin')
      d.pincode = pin
    }
    if (!d.line1 || !/\d/.test(d.line1) || !d.landmark || !c.city)
      return reply('address')
    if (!d.pincode) return reply('pin')
    const { line1, landmark, pincode } = d
    return propose(
      'address_update',
      { line1, landmark, pincode, city: c.city },
      [line1, landmark, c.city, pincode].join(', '),
    )
  }
  if (/^(no|nah|nahi|नहीं|இல்லை)[.! ]*$/.test(t)) c.draft = {}
  const intent = route(t)
  c.outcome = intent
  reply(intent)
  if (
    intent === 'human' ||
    (intent === 'redirect' && (c.misses = (c.misses || 0) + 1) >= 3)
  )
    takeover(c, now)
}
