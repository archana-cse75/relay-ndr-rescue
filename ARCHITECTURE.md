# Architecture

```mermaid
flowchart LR
  T[TMS sandbox] -->|Open NDR polling| A[TMS adapter]
  A --> S[Relay server]
  O[Operator inbox] <--> S
  C[Private customer chat] <--> S
  E[Evaluator HTTP client] <--> S
  S <--> D[(Encrypted records in SQLite)]
  S --> P[Conversation policy]
  P --> L[Local language classifier and templates]
  P -->|Confirmed operation| W[Durable pending write]
  W --> A
  A -->|Idempotent mutation| T
```

### Components and trust boundaries

- server.js owns request parsing, operator authorization, tenant routing, per-conversation promise queues, persistence and polling. One Node process is required. A separate write queue per process would break serialization.
- engine.js holds transitions. A reason-specific opening leads to collection, validation, confirmation, pending operation and final outcome. Corrections invalidate the proposal, with dates checked in Asia/Kolkata at proposal, confirmation and dispatch. Sunday is excluded. Address changes retain the shipment city. Cross-city moves require manual intervention.
- language.js routes unstructured questions by similarity to intent examples. High-impact decisions require explicit rules and confirmation. Stop requests bypass the classifier. Low-confidence turns redirect, then transfer. A customer opting out is immediately suppressed without acknowledgment. The client instruction is stricter than the sample labels.
- tms.js owns the fixed HTTPS origin, authentication, JSON serialization, rate control and retry policy. Simulation uses an in-process adapter. Only persisted conversations survive restart in simulation. Public chat UUIDs function as access tokens. Use TLS, protect links and avoid logging them. The operator can see chat text including any customer-entered address. There is no raw transcript logging or third-party AI processing.

### Data model

| SQLite record | Key and purpose |
|---|---|
| chats | Random conversation UUID, tenant fingerprint, unique tenant/NDR fingerprint and encrypted body |
| tenants | HMAC of evaluation key, AES-GCM encrypted credential, expiration |
| blocks | Tenant-scoped HMAC of phone or AWB fallback. Prevents future contact on recognized shipments |

The encrypted chat aggregate stores shipment summary, owner, draft fields, language, messages, milestones, timers, outcome and any in-flight operation. Avoiding joins simplifies atomic recovery. Queue scans decrypt aggregates and are suited to a pilot. A larger rollout needs a dedicated indexed projection, retention policy, finer-grained roles, authenticated customer links and a distributed job lease. Local demo keys are colocated with the database and offer no protection from a full directory compromise.

### Reliable writes and reconciliation

1. Poll status=open, 50 rows per page, following next_page. Reject repeated tokens by ending the scan. Deduplicate per tenant and NDR. Repeat five minutes after completion. No reliance on lossy webhook delivery. Rate limiter shares 30 calls per rolling minute per key, background waits at 20. Limiter state resets on process restart.
2. Serialize incoming turns per chat. On customer confirmation, store a random operation UUID and exact body with the conversation before dispatch. No database transaction spans an HTTP call.
3. Each dispatch retries up to four times with one Idempotency-Key. On an ambiguous failure, look for a successful matching operation ID on the shipment timeline. If no conclusive result exists, replay the same key. Honor Retry-After. Validation/auth errors require review. Durable retries run with increasing delay. The operator can retry the original operation from Review.
4. A crash after remote commit leaves the pending operation in SQLite. The worker resumes with the same UUID. Delivery correctness relies on the sandbox honoring its documented deduplication contract. Timeouts, exhausted retries and expired dates remain visible for manual reconciliation. The app cannot undo a booking already committed.
5. The operator timeline combines local chat messages and transition records. It does not mirror every external courier event. Polling currently discovers open reports only. External closures or edits by other systems require separate reconciliation.

### Measurement and rollout

Contacted counts a first inbound message. Resolved includes accepted address updates, prepaid switches, reattempts and confirmed returns. Provisional rescue excludes returns. Neither proves successful delivery. Compute final RTO and reattempt success from a mature courier cohort. Time to resolution is median minutes from attempted_at to operational completion.

For a wrong booking, pause further manual changes, compare the customer's last confirmation with the operation and courier history, inform the desk lead, arrange a verified correction, then add a regression case. Check daily duplicate counts, SLA breaches, opt-outs, false confirmations and failure rates by language before expanding.
