import { start, turn, complete, takeover, add, days, valid } from './engine.js'
const brands = [
  'The Souled Store',
  'Wakefit',
  'boAt',
  'Mamaearth',
  'Snitch',
  'Plum',
  'Bewakoof',
  'Sugar Cosmetics',
  'Bombay Shaving Co',
  'Lenskart Lite',
]
const cities = [
  'Mumbai',
  'Pune',
  'Delhi',
  'Chennai',
  'Bengaluru',
  'Jaipur',
  'Lucknow',
  'Coimbatore',
  'Patna',
  'Hyderabad',
]
const reasons = [
  'CUSTOMER_NOT_REACHABLE',
  'ADDRESS_ISSUE',
  'CUSTOMER_REFUSED',
  'FUTURE_DELIVERY_REQUESTED',
  'COD_NOT_READY',
]
export async function demo(now, sim, save) {
  for (let i = 0; i < 24; i++) {
    const created = now - (i * 4 + 3) * 60000
    const c = start(
      {
        brand: brands[i % 10],
        awb: 'DLV' + (80124590 - i * 17),
        reason_code: reasons[i % 5],
        city: cities[i % 10],
        language: ['en', 'hinglish', 'hi', 'ta', 'en'][i % 5],
        attempt_no: (i % 2) + 1,
        cod_amount: 499 + ((i * 137) % 950),
      },
      created,
      'demo',
    )
    const send = async (t) => turn(c, t, created + 30000, async () => true)
    if (i === 0 || i === 5) {
      await send('Can you deliver on ' + valid(now)[1] + ' in the evening?')
    } else if (i === 1) await send('Ghar ka number missing tha. PIN 41102')
    else if (i === 2 || i === 7 || i === 11) {
      await send('Can I speak with a human?')
    } else if (i > 7 && i !== 14) {
      await send(
        [
          'Tomorrow morning',
          'Full address: House 18, Maple Road, near City Park, 560038',
          'Return it',
          'Tomorrow evening',
          'Pay online',
        ][i % 5].replace('Tomorrow', valid(now)[1]),
      )
      if (c.proposal) {
        await send('Yes')
        await sim.write(c.awb, c.op)
        complete(c, created + 45000)
      }
    }
    save(c)
  }
}
