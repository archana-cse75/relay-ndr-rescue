import { paths } from './engine.js'
const base = 'https://d2fx6o52qv8n2b.cloudfront.net/v1/'
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export class TMS {
  constructor(key, send = fetch, sleep = wait) {
    this.key = key
    this.send = send
    this.sleep = sleep
    this.times = []
    this.pause = 0
  }
  async limit(background) {
    for (;;) {
      const now = Date.now()
      this.times = this.times.filter((x) => now - x < 60000)
      const delay = Math.max(
        this.pause - now,
        this.times.length >= (background ? 20 : 30)
          ? this.times[0] + 60000 - now
          : 0,
      )
      if (delay <= 0) {
        this.times.push(now)
        return
      }
      await this.sleep(delay + 10)
    }
  }
  async call(path, op, background = false) {
    for (let i = 0; i < 4; i++) {
      await this.limit(background)
      let res
      try {
        res = await this.send(base + path, {
          method: op ? 'POST' : 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(7000),
          headers: {
            Authorization: 'Bearer ' + this.key,
            ...(op
              ? { 'Content-Type': 'application/json', 'Idempotency-Key': op.id }
              : {}),
          },
          body: op ? JSON.stringify(op.body) : undefined,
        })
        if (res.ok)
          return res.status === 204
            ? {}
            : JSON.parse((await res.text()) || '{}')
      } catch {}
      if (res?.status === 429) {
        const h = res.headers.get('retry-after') || '5'
        this.pause = Math.max(
          this.pause,
          Number.isFinite(+h)
            ? Date.now() + 1000 * Number(h)
            : Date.parse(h) || Date.now() + 5000,
        )
      } else if (res && res.status >= 400 && res.status < 500)
        throw Object.assign(Error('TMS rejected request'), {
          status: res.status,
        })
      if (op && op.action !== 'opt_out' && res?.status !== 429) {
        // Only reconcile an exact operation ID, never a coincidental previous state.
        const s = await this.detail(op.awb).catch(() => null)
        if (
          s?.timeline?.some(
            (e) =>
              e.idempotency_key === op.id &&
              ['success', 'completed', 'applied'].includes(e.status),
          )
        )
          return s
      }
      if (i < 3) await this.sleep(400 * 2 ** i + Math.random() * 200)
    }
    throw Error('TMS unavailable')
  }
  async list(query, bg = false) {
    const x = await this.call('ndr?' + query, null, bg)
    const a = x.data ?? x
    const rows = Array.isArray(a)
      ? a
      : (a.items ?? a.events ?? a.ndrs ?? a.results ?? (a.awb ? [a] : null))
    if (!Array.isArray(rows)) throw Error('Unknown TMS list')
    return { rows, next: x.next_page ?? a.next_page ?? x.pagination?.next_page }
  }
  async detail(awb) {
    const x = await this.call('shipments/' + encodeURIComponent(awb))
    return x.data ?? x.shipment ?? x
  }
  async lookup(awb) {
    const { rows } = await this.list('awb=' + encodeURIComponent(awb))
    const n = rows.find((e) => e.awb === awb)
    if (!n) throw Object.assign(Error('Unknown AWB'), { status: 404 })
    return n.address ? n : { ...(await this.detail(awb)), ...n }
  }
  async pin(pin) {
    const x = await this.call('pincodes/' + pin).catch((e) => {
      if (e.status === 404) return { serviceable: false }
      throw e
    })
    const ok = x.serviceable ?? x.data?.serviceable ?? x.is_serviceable
    if (typeof ok !== 'boolean') throw Error('Unknown PIN response')
    return ok
  }
  write(awb, op) {
    return this.call(
      'shipments/' + encodeURIComponent(awb) + '/' + paths[op.action],
      { ...op, awb },
    )
  }
}
export class Sim {
  constructor() {
    this.results = new Map()
  }
  async pin(pin) {
    return /^[1-9]\d{5}$/.test(pin) && !['999999', '123456'].includes(pin)
  }
  async write(awb, op) {
    if (!this.results.has(op.id))
      this.results.set(op.id, { awb, action: op.action, body: op.body })
    return this.results.get(op.id)
  }
}
