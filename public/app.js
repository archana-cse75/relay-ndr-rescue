const $ = (s) => document.querySelector(s)
const app = $('#app'),
  dialog = $('#dialog')
const paths = {
  logo: 'M3 7h13l-4-4m4 4-4 4M21 17H8l4-4m-4 4 4 4',
  queue: 'M3 13 6 4h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',
  chart: 'M4 20V9m8 11V4m8 16v-7',
  box: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7 5l10 5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 5 0 0 1 16 0v2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  send: 'M3 3l18 9-18 9 4-9-4-9Zm4 9h14',
  plus: 'M12 5v14M5 12h14',
  open: 'M13 4h7v7m0-7L10 14M9 5H4v15h15v-5',
  back: 'M20 12H4m7-7-7 7 7 7',
  chat: 'M21 11a9 9 0 0 1-13 8l-5 2 1-6a9 9 0 1 1 17-4Z',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  filter: 'M4 6h16M7 12h10m-7 6h4',
}
function icon(k) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
}
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const reason = {
  CUSTOMER_NOT_REACHABLE: 'Unreachable',
  ADDRESS_ISSUE: 'Address issue',
  CUSTOMER_REFUSED: 'Refused delivery',
  FUTURE_DELIVERY_REQUESTED: 'Later delivery',
  COD_NOT_READY: 'Cash unavailable',
}
const labels = {
  waiting: 'Waiting',
  confirm: 'Confirming',
  human: 'Needs support',
  review: 'Review',
  pending: 'Syncing',
  rescued: 'Rescued',
  returned: 'Returned',
  closed: 'Closed',
  stopped: 'Opted out',
}
const language = {
  en: 'English',
  hi: 'हिन्दी',
  ta: 'தமிழ்',
  hinglish: 'Hinglish',
}
let token = '',
  mode = location.search === '?ops' ? 'live' : 'demo',
  data,
  current,
  tab = 'queue',
  category = 'all',
  filter = '',
  brand = '',
  query = '',
  panel = 'messages',
  last = '',
  timer
const chat = new URLSearchParams(location.search).get('chat')
const time = (x) =>
  new Date(x).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })
const age = (x) => {
  const n = Math.max(0, Math.floor((Date.now() - x) / 60000))
  return n < 1
    ? 'now'
    : n < 60
      ? n + 'm'
      : n < 1440
        ? Math.floor(n / 60) + 'h'
        : Math.floor(n / 1440) + 'd'
}
const opts = (obj, v) =>
  Object.entries(obj)
    .map(
      ([k, x]) =>
        `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(x)}</option>`,
    )
    .join('')
function toast(t) {
  $('#toast').textContent = t
  $('#toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => ($('#toast').hidden = true), 3500)
}
async function api(p, b) {
  const res = await fetch('/api/' + p + '?mode=' + mode, {
    method: b ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
    },
    body: b ? JSON.stringify(b) : undefined,
  })
  const x = await res.json()
  if (!res.ok) {
    if (res.status === 401 && !dialog.open) {
      dialog.innerHTML =
        '<form id="login"><h2>Operations sign in</h2><input placeholder="Operator password" required type="password" name="password"><button>Sign in</button></form>'
      dialog.showModal()
    }
    throw Error(x.error)
  }
  return x
}
const badge = (c) => `<span class="pill ${c.state}">${labels[c.state]}</span>`
const avatar = (c) =>
  `<span class="avatar color${(c.brand.charCodeAt(0) + c.brand.length) % 5}">${esc(c.brand.slice(0, 2).toUpperCase())}</span>`
const done = (c) =>
  ['rescued', 'returned', 'closed', 'stopped'].includes(c.state)
function stats() {
  const a = data.rows,
    n = a.length,
    r = a.filter((c) => c.state === 'rescued').length,
    closed = a.filter((c) => ['rescued', 'returned'].includes(c.state))
  const times = closed
    .map((c) => (c.finished - c.failed) / 60000)
    .sort((a, b) => a - b)
  const mid = Math.floor(times.length / 2)
  const med = times.length
    ? Math.round((times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2) +
      'm'
    : '—'
  return [
    ['box', 'Shipments', n],
    ['chat', 'Contacted', a.filter((c) => c.inbound).length],
    ['check', 'Resolved', closed.length],
    ['pulse', 'Rescue rate', n ? Math.round((100 * r) / n) + '%' : '—'],
    ['clock', 'Median resolution', med],
    ['user', 'Needs support', a.filter((c) => c.owner).length],
    ['check', 'Rescued', r],
    [
      'chart',
      'Cost / rescue',
      data.cost && r ? '₹' + (data.cost / r).toFixed(2) : '—',
    ],
  ]
}
const cards = (n) =>
  stats()
    .slice(0, n)
    .map(
      ([k, l, v]) =>
        `<article><i>${icon(k)}</i><div><small>${l}</small><strong>${v}</strong></div></article>`,
    )
    .join('')
function shell() {
  app.innerHTML = `<header><b class="logo">${icon('logo')}Relay</b><nav><button data-do="queue" class="${tab === 'queue' ? 'active' : ''}">${icon('queue')} Inbox</button><button data-do="chart" class="${tab === 'chart' ? 'active' : ''}">${icon('chart')} Insights</button></nav><div class="spacer"></div><span id="sync"></span><span class="profile">OP</span></header>
 <div class="wrap"><div class="title"><div><small class="eyebrow">DELLIVERY &nbsp; / &nbsp; LAST MILE</small><h1>${tab === 'queue' ? 'Delivery rescue' : 'Pilot insights'}</h1></div><div class="spacer"></div>${data.live ? '<select id="mode">' + opts({ demo: 'Simulation', live: 'TMS sandbox' }, mode) + '</select>' : ''}${mode === 'demo' ? '<button data-do="new">' + icon('plus') + ' New simulation</button>' : ''}</div>
 <section class="stats"></section><div id="board"></div></div>`
  if (tab === 'queue')
    $('#board').innerHTML =
      `<aside><div class="search"><label>${icon('search')}<input aria-label="Search shipments" id="q" placeholder="Search brand, AWB, city" value="${esc(query)}"></label><button class="outline" data-do="filter" aria-label="Filters">${icon('filter')}</button></div>
 <div class="filters" ${filter || brand ? '' : 'hidden'}><select aria-label="Reason" id="reason">${opts({ '': 'All reasons', ...reason }, filter)}</select><select aria-label="Brand" id="brand">${opts({ '': 'All brands', ...Object.fromEntries(data.rows.map((c) => [c.brand, c.brand])) }, brand)}</select></div>
 <div id="tabs"></div><div id="list"></div></aside><section id="case"></section>`
}
function list() {
  const cats = {
    all: () => true,
    open: (c) => !done(c),
    support: (c) => c.owner || c.state === 'review',
    resolved: (c) => ['rescued', 'returned'].includes(c.state),
  }
  const rows = data.rows.filter(
    (c) =>
      (!filter || filter === c.reason) &&
      (!brand || brand === c.brand) &&
      [c.brand, c.awb, c.city]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  $('#tabs').innerHTML = Object.entries(cats)
    .map(
      ([k, f]) =>
        `<button class="${category === k ? 'active' : ''}" data-do="group" data-value="${k}">${k} <em>${rows.filter(f).length}</em></button>`,
    )
    .join('')
  $('#list').innerHTML =
    rows
      .filter(cats[category])
      .slice(0, shown)
      .map(
        (c) =>
          `<button data-do="select" data-value="${c.id}" class="row ${c.id === current ? 'chosen' : ''}">${avatar(c)}<div><b>${esc(c.brand)}</b><small>${esc(c.awb)} · ${esc(c.city)}</small><div class="rowline">${badge(c)} ${reason[c.reason] || 'Other'}</div></div><small>${age(c.updated)}</small></button>`,
      )
      .join('') || '<p>No matching shipments.</p>'
  if (rows.filter(cats[category]).length > shown)
    $('#list').insertAdjacentHTML(
      'beforeend',
      '<button data-do="more">Show more shipments</button>',
    )
}
function bubbles(c, customer) {
  return c.messages
    .map(
      (m) =>
        `<div class="bubble ${(m.role === 'customer') === customer ? 'mine' : ''}"><small>${m.role === 'bot' ? 'Relay assistant' : m.role === 'customer' ? 'Customer' : 'Support'}</small>${esc(m.text)}<time>${time(m.at)}</time></div>`,
    )
    .join('')
}
function composer(placeholder) {
  return `<form id="compose"><input required autocomplete="off" name="text" maxlength="1500" aria-label="Message" placeholder="${placeholder}"><button aria-label="Send">${icon('send')}</button></form>`
}
function detail(c) {
  const can = !done(c) && !c.operation
  $('#case').innerHTML =
    `<div class="casehead"><button class="back" aria-label="Back to inbox" data-do="back">${icon('back')}</button>${avatar(c)}<div><h2>${esc(c.brand)}</h2><small>${esc(c.awb)} · ${esc(c.city)}</small></div><div class="spacer"></div><a class="outline" href="/?chat=${c.id}" target="_blank" rel="noopener">${icon('open')} Customer chat</a></div>
 <div class="meta">${[
   ['Exception', reason[c.reason]],
   ['Attempt', '#' + c.attempt],
   ['COD', c.amount ? '₹' + c.amount : '—'],
   ['Language', language[c.lang]],
   ['Status', badge(c)],
 ]
   .map(
     ([k, v]) => `<div><small>${k}</small>${k === 'Status' ? v : esc(v)}</div>`,
   )
   .join('')}</div>
 <div class="switch"><button class="${panel === 'messages' ? 'active' : ''}" data-do="messages">Conversation</button><button class="${panel === 'timeline' ? 'active' : ''}" data-do="timeline">Timeline</button><div class="spacer"></div><small>IST</small></div>
 <div class="thread">${
   panel === 'messages'
     ? bubbles(c, false)
     : [
         ...c.timeline,
         ...c.messages.map((m) => ({
           at: m.at,
           label: m.role + ' · ' + m.text,
         })),
       ]
         .sort((a, b) => a.at - b.at)
         .map(
           (e) =>
             `<div class="event"><time>${time(e.at)}</time>${esc(e.label)}</div>`,
         )
         .join('')
 }</div>
 ${can && c.owner ? composer('Reply as support…') : ''}
 <footer>${icon(c.owner ? 'user' : 'pulse')} ${done(c) ? labels[c.state] : c.operation ? 'Write pending review' : c.owner ? 'Human support' : c.proposal ? 'Awaiting confirmation' : 'Assistant active'}<div class="spacer"></div>${c.state === 'review' ? '<button data-do="retry">Retry same operation</button>' : ''}${can ? `<button data-do="${c.owner ? 'release' : 'take'}">${c.owner ? 'Resume assistant' : 'Take over'}</button>` : ''}</footer>`
  scrollEnd()
}
function scrollEnd() {
  const t = $('.thread')
  if (t) t.scrollTop = t.scrollHeight
}
function insights() {
  const a = data.rows
  $('#board').innerHTML =
    `<div class="analysis"><h2>Exceptions by reason</h2>${Object.entries(reason)
      .map(([k, v]) => {
        const n = a.filter((c) => c.reason === k).length
        return `<label>${v}<progress max="${a.length || 1}" value="${n}"></progress><b>${n}</b></label>`
      })
      .join(
        '',
      )}</div><div class="analysis"><h2>Reading these metrics</h2><p>Contacted counts customer replies. Resolved includes accepted corrections and returns. Rescue rate counts confirmed corrective actions across all shipments. Final delivery is unverified.</p><p>Median time runs from failed attempt to resolution. Cost uses the configured pilot spend. A dash means unavailable.</p><p>${mode === 'demo' ? 'Simulated data only. No external deliveries.' : esc(data.sync)}</p></div>`
}
let seq = 0,
  shown = 100
async function refresh(force = false) {
  const id = ++seq
  try {
    if (chat) {
      const c = await api('chat/' + encodeURIComponent(chat))
      if (id !== seq) return
      if (!$('.thread'))
        app.innerHTML = `<div class="phone"><header>${avatar(c)}<div><b>${esc(c.brand)}</b><small>Delivery support · IST</small></div></header><div class="thread"></div><div id="input"></div></div>`
      if (last !== JSON.stringify(c)) {
        last = JSON.stringify(c)
        $('.thread').innerHTML = bubbles(c, true)
        scrollEnd()
      }
      if (done(c)) $('#input').innerHTML = '<p>' + labels[c.state] + '</p>'
      else if (!$('#compose')) $('#input').innerHTML = composer('Message…')
      return
    }
    const x = await api('queue')
    if (id !== seq) return
    data = x
    if (!$('#board') || force) shell()
    $('#sync').textContent =
      mode === 'demo'
        ? 'Simulation'
        : data.sync.startsWith('Sync failed')
          ? 'Retrying'
          : 'TMS sandbox'
    $('.stats').innerHTML = cards(tab === 'queue' ? 5 : 8)
    if (tab === 'chart') return insights()
    current ??= data.rows[0]?.id
    list()
    if (!current) {
      $('#case').innerHTML = '<p>Waiting for shipments…</p>'
      return
    }
    const c = await api('case/' + current)
    if (id !== seq) return
    const key = panel + JSON.stringify(c)
    if (last !== key || force) {
      last = key
      detail(c)
    }
  } catch (e) {
    toast(e.message)
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]')
  if (!b) return
  const { do: a, value: v } = b.dataset
  try {
    if (a === 'new') {
      dialog.innerHTML = `<form id="new"><h2>Simulate a failed delivery</h2><label>Failure reason<select name="reason">${opts(reason)}</select></label><label>Language<select name="lang">${opts(language)}</select></label><button>Create conversation</button><button type="button" class="outline" data-do="cancel">Cancel</button></form>`
      dialog.showModal()
      return
    }
    if (a === 'cancel') return dialog.close()
    if (a === 'more') {
      shown += 100
      return list()
    }
    if (a === 'group') {
      category = v
      return list()
    }
    if (a === 'filter') {
      const f = $('.filters')
      f.hidden = !f.hidden
      return
    }
    if (a === 'select') {
      current = v
      panel = 'messages'
      app.classList.add('focus')
    }
    if (a === 'back') {
      app.classList.remove('focus')
      return
    }
    if (a === 'messages' || a === 'timeline') panel = a
    if (a === 'retry' || a === 'take' || a === 'release')
      await api('case/' + current, { action: a })
    if (['queue', 'chart'].includes(a)) {
      tab = a
      app.classList.remove('focus')
      return refresh(true)
    }
    await refresh()
  } catch (e) {
    toast(e.message)
  }
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    query = e.target.value
    list()
  }
})
document.addEventListener('change', (e) => {
  const { id, value } = e.target
  if (id === 'mode') {
    mode = value
    current = null
    filter = brand = query = ''
    category = 'all'
    return refresh(true)
  }
  if (id === 'brand') brand = value
  if (id === 'reason') filter = value
  list()
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target,
    b = Object.fromEntries(new FormData(f))
  f.querySelector('button').disabled = true
  try {
    if (f.id === 'login') {
      token = b.password
      dialog.close()
    }
    if (f.id === 'new') {
      current = (await api('new', b)).id
      dialog.close()
      query = filter = brand = ''
      category = 'all'
      panel = 'messages'
      tab = 'queue'
      app.classList.add('focus')
      return refresh(true)
    }
    if (f.id === 'compose') {
      await api(chat ? 'chat/' + encodeURIComponent(chat) : 'case/' + current, {
        ...b,
        action: 'send',
      })
      f.reset()
    }
    await refresh()
  } catch (e) {
    toast(e.message)
  } finally {
    f.querySelector('button').disabled = false
  }
})
refresh()
setInterval(() => {
  if (!dialog.open && !document.hidden && !$('#compose input')?.value) refresh()
}, 4000)
