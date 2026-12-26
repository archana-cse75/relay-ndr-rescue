# Verification · 26 December 2026

- Imported the v1.1 pilot in a temporary local database. The operator API returned 2,000 rows with 2,000 distinct AWBs and no phone or address fields in the listing.
- Offline regression on a Monday clock produced 300/300 action and selected-field checks across 130 distinct scripts. English 94, Hinglish 88, Hindi 69 and Tamil 49. The implementation was developed with access to these examples. This is a regression result, not a held-out accuracy estimate.
- Action counts: 97 reattempt, 55 address, 31 prepaid, 26 RTO, 21 no reply, 20 polite closure, 18 redirect, 17 no promise and 15 opt-out. The scorer requires silence on STOP. The supplied labels request one acknowledgment instead. PIN format is tested offline with a stub. Hosted serviceability remains unverified.
- Browser exercise: an English customer confirmed a future evening slot. The operations timeline showed a recorded simulated reattempt and updated the case to Rescued.
- Local integration: HTTP evaluator routes used a fake TMS that accepted the write and lost its response. Concurrent confirmations produced two upstream attempts sharing one operation key and one simulated booking.
- Hosted sandbox: tenant creation repeatedly returned HTTP 500 INTERNAL. No working key was obtained. Confirm the list response envelope, timeline fields, PIN response, remote mutations and replay behavior with an isolated tenant before submission. Docker and external deployment were not exercised.
