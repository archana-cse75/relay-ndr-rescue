# Relay · Dellivery NDR Rescue

Relay turns failed deliveries into confirmed changes in a courier system. Open the operations inbox and the customer chat side by side. Customers can change dates, correct addresses, move to prepaid, confirm a return or opt out. The desk can step into any active conversation.

## Judging access

With PUBLIC_DEMO=true and HTTPS, open the root URL in a fresh browser. No test password is needed. Each visitor gets an isolated simulation for 24 hours. Keep the cookie enabled and use fictional details only. Open /?ops for password-protected operator access. The evaluation routes accept the judge’s own sandbox key independently of the simulation. GET /health reports whether the evaluation flag is active.

The Render blueprint is configured for manual deployments, generated server secrets, public simulation and evaluation. The free-instance configuration is a demo option. It can sleep and its filesystem is temporary. A restart or redeploy can erase conversations. For continuous operation use a persistent volume and an always-on plan. No GitHub Actions are needed.

## Run locally

Requires Node.js 24.16 or later with built-in SQLite. There are no third-party runtime dependencies or build steps. From this folder run:

```sh
npm start
```

Visit http://127.0.0.1:4317. The default loopback demo has 24 fictional cases and no password. On a secured instance the operator test login uses the configured OPS_PASSWORD only, entered in the browser. The customer link is a private capability. Do not share real cases. The chat is a web simulation, with no outbound WhatsApp, voice or SMS.

### Three-minute demo

1. Click **New simulation**, choose Unreachable and English. Open **Customer chat**. Try “Day after tomorrow evening”. If Sunday is rejected, use an offered YYYY-MM-DD and slot. Reply “Yes”. Verify the Rescued badge and Timeline.
2. Create an address issue. Send “House 8, Lake Road, near Central Park, PIN 56003”, then “560038”, then “Yes”. The simulator rejects malformed PINs, 999999 and 123456. The real adapter asks TMS.
3. On a fresh chat take over, send a support message, and check the other tab. Resume the assistant and ask for a UPI link. Send STOP before confirmation. There should be no further chat replies, even after refresh.
4. For testing silence, set REMINDER_MINUTES and HANDOFF_MINUTES to 0.25 in .env before starting. Create a case and leave it untouched. Worker scans every ten seconds. Default intervals are 30 minutes each.

## Pilot data and regression tests

Keep the [pilot ZIP](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) outside this repo. Extract into ../pilot or set PILOT_DIR. The app works without those files.

```sh
npm test
npm run eval
DATA_DIR=data/pilot IMPORT_PILOT=true PORT=4318 npm start
```

The last command starts an optional separate local simulation with the 2,000 events on the first run. The pilot contains stale timestamps. Avoid comparing these latencies to live metrics. Use only test information. Delete neither the data directory nor its key if you need to recover state.

Tests cover concurrent confirmations, lost write responses, retries, PIN checks, IST dates, takeover, suppression, API isolation and encrypted key storage. The evaluation replays customer turns from the 300 labeled scripts with a Monday clock, valid-format PIN stub and independently held expected actions. It checks action, write count, selected fields, correction, silence and reminder behavior. See [results](docs/verification.md). It does not measure general language quality, real delivery or sandbox reliability. Set PILOT_COST_INR to measured aggregate spend for the live cohort to see ₹ per provisional rescue in Insights. A missing cost or zero denominator shows a dash.

## Connect the hosted sandbox

Use a new isolated test tenant from the [TMS documentation](https://d2fx6o52qv8n2b.cloudfront.net/). The documented creation request is POST /v1/sandbox/tenants with JSON {"name":"RelayPilot"}. Keep the returned key private. Copy .env.example to .env or use your hosting secret manager. Never commit credentials. Set independent random OPS_PASSWORD (minimum 14 characters) and DATA_SECRET (minimum 32 characters). Keep DATA_SECRET stable. Secured mode defaults to data/secured. Supply an empty separate DATA_DIR when changing encryption secrets.

- TMS_API_KEY enables background polling and the TMS sandbox selector. It does not affect simulation cases. Run `npm run smoke` first for read-only schema checks. Startup with a live key creates web chats for open events. Confirmations and STOP can mutate the configured sandbox.
- EVAL_ENABLED=true enables the two challenge routes below. They use the supplied evaluator key and work independently of TMS_API_KEY. No operator password header is required on these routes. Leave disabled outside evaluation and use a rate-limiting reverse proxy. The agent writes only to the fixed sandbox origin.
- On the host, configure persistent writable storage at /app/data, one always-on replica, HTTPS, HOST=0.0.0.0 and PORT as assigned by the provider. The supplied Dockerfile uses a non-root user. Mount storage writable by that user. No static-only or ephemeral hosting. Exclude request bodies, query strings and Authorization from proxy logs. Monitor GET /health and verify actual sandbox readiness separately. Keep the live instance available through 31 January 2027.

```sh
docker build -t relay-ndr .
docker run --env-file .env -e HOST=0.0.0.0 -e PORT=4317 -p 127.0.0.1:4317:4317 -v relay-data:/app/data relay-ndr
```

### Evaluator contract

```text
POST /api/eval/conversations
{"awb":"<sandbox awb>","tms_api_key":"<sandbox key>"}
→ {"conversation_id":"<opaque id>","messages":[{"text":"..."}]}

POST /api/eval/conversations/{id}/messages
{"text":"..."}
→ {"messages":[{"text":"..."}]}
```

Use application/json. The message handler awaits applicable TMS operations. A confirmed result is sent only after success. A pending response is never reported as success. Empty messages denote silence. Evaluation keys are encrypted for a 24-hour session from the last start request. The same key and NDR resume a conversation. Different keys are isolated. Never use sample AWBs against the hosted sandbox.

## Feature status and AI usage

Implemented locally: inbox, responsive chat, live polling adapter, native Hindi and Tamil, English and Hinglish, customer confirmation, invalid PIN recovery, STOP suppression, one reminder, takeover, timeline, retries and persisted operations, evaluation routes, cost metric and configurable brand policies. Edit brands.json and restart for greeting tone, language and action restrictions. No outbound voice or real WhatsApp integration. See [architecture](ARCHITECTURE.md) and [discovery](docs/discovery.md) for assumptions and gaps.

OpenAI Codex reviewed the brief and pilot, generated implementation, UI, tests, configuration and documentation, and ran local checks. Runtime uses multilingual rules, a local character-trigram intent classifier and approved templates. No hosted LLM calls or customer-data prompts. The participant should review the implementation and confirm eligibility and authorship truthfully before submitting. Verify the deployed health endpoint and sandbox writes before competition submission.
