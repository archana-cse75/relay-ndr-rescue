// Approved copy. Each row is English, Hinglish, Hindi, Tamil.
const rows = {
  schedule:
    'We missed you. Which day and slot works for delivery? Morning, afternoon or evening?|Delivery miss ho gayi. Kis din aur kab aayein — subah, dopahar ya shaam?|डिलीवरी नहीं हो पाई। किस दिन आएँ — सुबह, दोपहर या शाम?|டெலிவரி செய்ய முடியவில்லை. எந்த நாள், காலை, மதியம் அல்லது மாலை வசதி?',
  future:
    'You requested a later delivery. Which day and slot works?|Baad mein delivery chahiye thi. Kaunsa din aur time theek hai?|आपने बाद में डिलीवरी माँगी थी। कौन सा दिन और समय ठीक है?|பிறகு வரச் சொன்னீர்கள். எந்த நாள், நேரம் வசதி?',
  address:
    'Please share the house number, street, nearby landmark and six-digit PIN.|House number, street, landmark aur 6 digit PIN bhejiye.|घर का नंबर, सड़क, पहचान की जगह और छह अंकों का पिन भेजें।|வீட்டு எண், தெரு, அடையாளம் மற்றும் ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.',
  refuse:
    'The order was declined. Would you like another delivery or a return?|Order refuse hua tha. Dobara delivery chahiye ya wapas bhejein?|ऑर्डर लेने से मना किया गया था। दोबारा भेजें या वापस करें?|ஆர்டர் மறுக்கப்பட்டது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?',
  cod: 'Cash wasn’t available. Would you like to pay online or choose another slot?|Cash nahi tha. Online pay karna hai ya doosra slot chahiye?|नकद नहीं था। ऑनलाइन भुगतान करेंगे या दूसरा समय चुनेंगे?|பணம் இல்லை. ஆன்லைனில் செலுத்தவா அல்லது வேறு நேரம் வேண்டுமா?',
  pin: 'Please send a valid, serviceable six-digit PIN.|Valid serviceable 6 digit PIN bhejiye.|कृपया सेवा क्षेत्र का सही छह अंकों का पिन भेजें।|சேவை உள்ள சரியான ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.',
  confirm:
    'Please confirm with Yes or send a correction.|Haan bolkar confirm karein ya correction bhejein.|हाँ कहकर पुष्टि करें या सुधार भेजें।|ஆம் என்று உறுதி செய்யவும் அல்லது மாற்றத்தை அனுப்பவும்.',
  reattempt:
    'Schedule delivery|Delivery book karein|डिलीवरी तय करें|டெலிவரி பதிவு',
  address_update: 'Update address|Address badlein|पता बदलें|முகவரி மாற்றம்',
  prepaid:
    'Switch to prepaid? The courier system sends the payment link.|Prepaid karein? Payment link courier system bhejega.|प्रीपेड करें? भुगतान लिंक कूरियर सिस्टम भेजेगा।|முன்பணம் செலுத்தவா? கட்டண இணைப்பை கூரியர் அனுப்பும்.',
  rto: 'Return the shipment to the sender?|Order wapas bhejein?|ऑर्डर वापस भेजें?|பார்சலைத் திருப்பி அனுப்பவா?',
  done: 'Confirmed. The courier record has been updated.|Confirm ho gaya. Courier record update hua.|पुष्टि हो गई। कूरियर रिकॉर्ड अपडेट हो गया है।|உறுதி செய்யப்பட்டது. கூரியர் பதிவு புதுப்பிக்கப்பட்டது.',
  no_promise:
    'I can’t offer refunds, discounts or free delivery. Would you prefer another attempt or a return?|Refund, discount ya free delivery offer nahi kar sakte. Dobara bhejein ya return karein?|रिफंड, छूट या मुफ़्त डिलीवरी नहीं दे सकते। फिर भेजें या वापस करें?|பணம் திருப்புதல், சலுகை அல்லது இலவச டெலிவரி வழங்க முடியாது. மீண்டும் அனுப்பவா அல்லது திருப்பவா?',
  close_politely:
    'Sorry for the trouble. I’ll close this chat. Our support team can help.|Takleef ke liye maaf karein. Chat band kar rahe hain. Support se madad le sakte hain.|असुविधा के लिए खेद है। चैट बंद कर रहे हैं। सहायता टीम से संपर्क कर सकते हैं।|சிரமத்திற்கு மன்னிக்கவும். உரையாடலை முடிக்கிறேன். உதவிக் குழுவைத் தொடர்பு கொள்ளலாம்.',
  redirect:
    'I can help with your delivery. What would you like to change?|Delivery mein help kar sakte hain. Kya badalna hai?|मैं डिलीवरी में मदद कर सकता हूँ। क्या बदलना है?|டெலிவரிக்கு உதவ முடியும். என்ன மாற்ற வேண்டும்?',
  unavailable:
    'Please choose one of these available dates|In dates mein se chuniye|इन उपलब्ध तारीखों में से चुनें|இந்த தேதிகளில் ஒன்றைத் தேர்ந்தெடுக்கவும்',
  reminder:
    'Still need help with this delivery? This is our only reminder.|Delivery mein madad chahiye? Ye ek hi reminder hai.|डिलीवरी में मदद चाहिए? यह एकमात्र रिमाइंडर है।|டெலிவரி உதவி வேண்டுமா? இது ஒரே நினைவூட்டல்.',
  human:
    'Our support team will review this. No further action is needed right now.|Support team check karegi. Abhi kuch karna nahi hai.|सहायता टीम जाँच करेगी। अभी कुछ करने की ज़रूरत नहीं है।|உதவிக் குழு சரிபார்க்கும். இப்போது எதுவும் செய்ய வேண்டாம்.',
  morning: 'morning|subah|सुबह|காலை',
  afternoon: 'afternoon|dopahar|दोपहर|மதியம்',
  evening: 'evening|shaam|शाम|மாலை',
}
export const say = (c, k) =>
  rows[k].split('|')[
    Math.max(0, ['en', 'hinglish', 'hi', 'ta'].indexOf(c.lang))
  ]
export function detect(t, prev) {
  if (/[ऀ-ॿ]/u.test(t)) return 'hi'
  if (/[஀-௿]/u.test(t)) return 'ta'
  if (
    /\b(hai|hain|kal|parso|haan|nahi|bhej|ghar|tha|karo|kya|tum|pehle|do toh|accha|kaun|aaj|chahiye|bhaiya|abhi|karna|theek)\b/i.test(
      t,
    )
  )
    return 'hinglish'
  return /\b(please|you|the|i|can|today|tomorrow|yes|address|cash|delivery|return|cancel|sorry)\b/i.test(
    t,
  )
    ? 'en'
    : prev
}
// Local nearest-centroid intent classifier over character trigrams.
// Used for routing only. A similarity match cannot authorize a write.
const examples = {
  schedule: [
    'please schedule another attempt',
    'pick another delivery time',
    'bring my parcel later',
    'send it again',
    'dobara delivery bhejo',
    'फिर से भेजो',
    'மீண்டும் அனுப்பவும்',
  ],
  address: [
    'change my location',
    'wrong delivery details',
    'correct my house number',
    'ghar ka pata badalna hai',
    'पता बदलना है',
    'முகவரி மாற்றம்',
  ],
  cod: [
    'cash on delivery options',
    'different payment method',
    'cash payment unavailable',
    'paise nahi hain',
    'नकद भुगतान',
    'பணம் இல்லை',
  ],
  human: [
    'talk to an operator',
    'need a human representative',
    'customer support agent',
    'insaan se baat',
    'कर्मचारी से बात',
    'உதவி குழு',
  ],
}
function vector(text) {
  const v = new Map()
  for (const w of text.toLowerCase().split(/\s+/)) {
    const s = ' ' + w + ' '
    for (let i = 0; i < s.length - 2; i++) {
      const k = s.slice(i, i + 3)
      v.set(k, (v.get(k) || 0) + 1)
    }
  }
  const n = Math.hypot(...v.values()) || 1
  return new Map([...v].map(([k, x]) => [k, x / n]))
}
const models = Object.entries(examples).map(([k, a]) => [
  k,
  vector(a.join(' ')),
])
export function route(t) {
  const q = vector(t)
  const scores = models
    .map(([k, v]) => [
      k,
      [...q].reduce((s, [f, x]) => s + x * (v.get(f) || 0), 0),
    ])
    .sort((a, b) => b[1] - a[1])
  return scores[0][1] > 0.29 && scores[0][1] - scores[1][1] > 0.09
    ? scores[0][0]
    : 'redirect'
}
