# Proposed Provider-Agnostic Architecture

This is a target design for incremental modernization, not an implementation approval. It preserves the small reusable send concept while replacing global state and unauthenticated routes with explicit contracts.

```mermaid
flowchart TB
  Client[ERP / CRM / AI agent] --> API[Authenticated integration API]
  API --> Auth[AuthN/AuthZ + tenant policy]
  API --> Outbox[Transactional outbox]
  Outbox --> Queue[Durable outbound queue]
  Queue --> Router[Provider router / account ownership]
  Router --> Cloud[Official Cloud API adapter]
  Router --> Web[Isolated WhatsApp Web adapter<br/>temporary/exception only]
  Cloud --> Meta[Meta Graph API]
  Web --> Browser[Hardened browser worker]
  Browser --> WA[WhatsApp Web]
  Meta --> Inbound[Webhook receiver + signature/replay verification]
  Inbound --> InQueue[Durable inbound/event queue]
  InQueue --> Processor[Idempotent message processor]
  Processor --> Store[(Message/account/event store)]
  Processor --> Delivery[Webhook delivery worker]
  Delivery --> Client
  Router --> Store
  Media[Encrypted media store] --> API
  Observ[Logs, metrics, traces, audit alerts] --> API
  Observ --> Queue
  Observ --> Cloud
  Observ --> Web
```

## Contract boundaries

1. **Account service:** tenant-scoped accounts, provider type, phone number identity, status, ownership lease, and encrypted credential references. Never expose raw provider credentials.
2. **Provider adapter:** common operations such as `connect`, `disconnect`, `sendText`, `sendMedia`, `getStatus`, and event normalization. Capability discovery must be explicit because Cloud API and Web automation differ.
3. **Inbound/event adapter:** normalize provider events into immutable, deduplicated events with provider event IDs and timestamps.
4. **Outbound service:** validate, authorize, persist an intent, assign an idempotency key, enqueue, retry with bounded exponential backoff, and expose accepted/sent/failed states.
5. **Webhook delivery:** signed delivery to configured clients, durable attempts, backoff, dead-letter handling, and replay-safe event IDs.
6. **Media service:** size/type scanning, encrypted object storage, retention, signed short-lived access, and provider-specific upload lifecycle.
7. **Operations:** readiness/liveness, connection state, queue depth, send latency, failure rate, auth failures, rate-limit events, and audit records.

## Provider comparison

| Concern | Current Web adapter | Cloud API adapter |
|---|---|---|
| Authentication | QR/device session and local browser state | Meta credentials/tokens and phone-number registration |
| Hosting | Browser process and session filesystem required | Meta hosts the platform API; application hosts API/webhook integration |
| Inbound | Library events | Signed webhooks |
| Delivery/status | Library-dependent and currently unused | API/webhook contract |
| Templates/official business controls | Not implemented; capability depends on Web client | First-class Business Platform concepts |
| Horizontal scale | Requires session ownership and browser isolation | Queue/API workers with account-aware limits |
| Compliance risk | Higher unofficial automation risk | Official platform path; still subject to policy and consent requirements |

Meta's current documentation identifies Cloud API as preferred and describes Graph API, bearer authorization, message types/templates, and webhooks: [Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/). This proposal therefore treats the Web adapter as a controlled compatibility bridge, not the default production provider.

## Recommended deployment shape

Start with one API process, one durable queue, one relational store, and one worker pool only after requirements and constraints are approved. A relational store is justified by transactional outbox/idempotency/account relationships; a durable queue is justified by retry/backpressure and decoupling provider latency. Exact products are intentionally not selected until workload, hosting, compliance, and recovery objectives are known.

For the temporary Web adapter, use one isolated worker per account or a lease-based single owner, encrypted persistent volume, strict filesystem permissions, sandboxed browser, no public QR endpoint, and explicit account recovery/runbook. Do not share a LocalAuth directory between replicas.

## Non-functional requirements

- Authenticated, tenant-scoped API with least privilege.
- At-least-once processing with idempotent send/event keys and documented duplicate behavior.
- Bounded payloads, timeouts, retries, circuit breakers, per-account rate limits, and dead-letter queues.
- Graceful shutdown that stops intake, drains bounded work, releases account leases, and closes browser/API clients.
- Structured logs with redaction, metrics, traces, audit logs, and alerts.
- Encrypted credentials/media, retention policy, backup/restore tests, and access review.
- Contract tests for each provider adapter and failure-injection tests for restart/network/auth loss.
