# Phase 0 — Legacy WhatsApp Integration Audit

**Scope and date.** Repository-only discovery performed 2026-12-17 at commit `d5d1f7a`. No application code, dependencies, runtime state, WhatsApp account, production webhook, or database was modified or accessed.

## Executive summary

This is a small Node.js CommonJS service exposing an Express app with two routes: `GET /qr` and `POST /send`. At module load it creates one global `whatsapp-web.js` client, launches a headless Puppeteer browser, uses `LocalAuth`, converts the QR payload to a data URL, and sends plain text to a single chat. It is an unofficial WhatsApp Web automation integration, not Meta Cloud API, On-Premises API, Baileys, or a provider SDK. Evidence: `server.js:1-29,31-63`, `package.json:13-17`.

The code is a useful proof of concept for one local account, but it is not a production-ready integration service. There is no API authentication, authorization, tenant/account model, durable message/session database, webhook endpoint, status model, retry/idempotency layer, health/readiness endpoint, graceful shutdown, rate limiting, observability, or deployment configuration. The QR endpoint exposes the current pairing credential to any caller and the send route allows any caller to send through the account. `--no-sandbox` further increases browser isolation risk (`server.js:10-12`).

**Verdict: REQUIRES MAJOR REFACTORING.** The reusable core is small: Express composition, the WhatsApp Web adapter call, QR rendering, and the endpoint tests. The integration mechanism should be isolated behind an adapter and an official Cloud API path should be evaluated as the target for business/production use. Meta describes Cloud API as the preferred current solution and states that the On-Premises API can no longer send messages after its October 23, 2025 sunset: [Cloud vs. On-Premises](https://developers.facebook.com/docs/whatsapp/cloud-vs-onprem/) and [On-Premises sunset](https://developers.facebook.com/docs/whatsapp/on-premises/sunset/).

## Evidence inventory

| Area | Verified evidence | Assessment |
|---|---|---|
| Language/runtime | CommonJS JavaScript; `package.json`; Node runtime was `v22.23.1` in audit environment | No runtime version is pinned in repository. |
| Framework | Express `5.1.0` | Single process, single module-level app. |
| WhatsApp | `whatsapp-web.js ^1.32.0`, `Client`, `LocalAuth`, Puppeteer (`server.js:2,10-29`) | WhatsApp Web browser automation. |
| Persistence | `.gitignore` excludes `.wwebjs_auth/` and `.wwebjs_cache/`; no DB, migration, or storage code | LocalAuth persistence is expected but not versioned, backed up, encrypted, or isolated. |
| API | `POST /send`, `GET /qr` | No auth, versioning, schema contract, or standard error envelope. |
| Tests | `server.test.js`, Jest/Supertest declarations | Tests mock WhatsApp and cover only happy/validation HTTP behavior. They were not runnable because `node_modules` is absent. |
| Deployment/CI | No Dockerfile, compose, CI workflow, health check, or environment configuration | Deployment is manual and unspecified. |
| Git state | `main` clean and aligned with `origin/main`; 10-file repository including lockfile | No uncommitted changes observed before documentation creation. |

## Current architecture and lifecycle

`index.js:1-4` imports `server.js` and listens on fixed port `3000`. Importing `server.js` immediately initializes the WhatsApp client (`server.js:10-29`), so tests and any consumer of the Express app also trigger client setup unless mocked. The only state is process memory (`qrCodeImage`) plus the library's local authentication directory.

The actual integration mechanism is confirmed by both source and lockfile: `whatsapp-web.js 1.32.0` depends on Puppeteer `18.2.1`; the code uses `Client`, `LocalAuth`, QR events, and `sendMessage`. There is no Meta Graph API URL, bearer token, webhook signature, Baileys, WPPConnect, whatsapp-web.js alternative, queue, or database.

```mermaid
flowchart LR
  Caller[Unauthenticated HTTP caller] --> Express[Express app]
  Express --> QR[GET /qr]
  Express --> Send[POST /send]
  Send --> Client[Singleton whatsapp-web.js Client]
  Client --> Browser[Headless Puppeteer / WhatsApp Web]
  Browser --> WA[WhatsApp service]
  Client --> Auth[LocalAuth: .wwebjs_auth]
  Client --> QRState[In-memory qrCodeImage]
  QR --> QRState
```

## End-to-end flows

1. **Connection:** module load constructs `Client({ authStrategy: new LocalAuth(), puppeteer: { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] } })`; `initialize()` is called. On `qr`, QR text becomes a base64 data URL; on `ready`, the in-memory QR is cleared. No `authenticated`, `auth_failure`, `disconnected`, `change_state`, or reconnect handler exists.
2. **Incoming message:** not implemented. There is no `message` listener, inbound persistence, webhook, or consumer callback.
3. **Outgoing message:** caller sends JSON `{number,message}`; only truthiness is checked; `@c.us` is appended if missing; `client.sendMessage` is awaited; success is `{status:'Mensaje enviado'}`, failure is a generic 500. There is no idempotency key, timeout, queue, status record, or delivery confirmation.
4. **Restart recovery:** `LocalAuth` may restore a browser session from local disk, but the directory is not part of the repository/deployment contract and no recovery or corruption handling is implemented. This is therefore **partially supported, not verified**.
5. **Network recovery:** no explicit reconnect, retry, backoff, or circuit breaker is present. **Not implemented/not verified.**
6. **Status/webhook:** no status events or outbound webhook delivery exist. **Not implemented.**

## Scores

| Dimension | Score | Basis |
|---|---:|---|
| Architecture | 2/10 | Minimal proof-of-concept composition; no boundaries or lifecycle management. |
| Code quality | 4/10 | Small and readable, but global side effects, weak validation, and generic errors. |
| Security | 1/10 | Public QR and send operations, no auth, unsafe browser flags, no rate limits. |
| Reliability | 1/10 | No recovery, queue, timeout, shutdown, or durable message state. |
| Scalability | 0/10 | One singleton client and local filesystem; no multi-account ownership. |
| Maintainability | 3/10 | Few files and dependencies, but integration/business/API concerns are coupled. |
| Test coverage | 2/10 | Three narrow route tests; runtime test execution blocked; no integration/lifecycle tests. |
| Production readiness | 1/10 | Unsafe for internet exposure or business-critical messaging. |

## Capability and risk conclusions

Implemented only in code: QR generation/display, one-account WhatsApp Web initialization, and plain text send. Receiving is claimed in the README but has no listener and is therefore not implemented. There are no media, voice, quotes, receipts, contacts, groups, history, interactive/template messages, scheduling, bulk controls, chatbot, multi-account, multi-tenant, external API auth, or AI integration.

The principal risks are unauthorized account pairing/sending, loss or exposure of the local WhatsApp session, account restriction due to unofficial Web automation and abuse, browser compromise surface from `--no-sandbox`, denial of service from unlimited JSON input and unbounded send concurrency, and dependency exposure. `npm audit --json --ignore-scripts` returned 41 findings: 2 critical, 16 high, 22 moderate, 1 low. This is a snapshot of the lockfile/dependency graph on the audit date; no fix was applied.

## Modernization recommendation

Choose **incremental modernization**, with an explicit Cloud API migration track. First protect and observe the existing adapter for a controlled local bridge; then introduce provider-neutral contracts, account/tenant boundaries, durable outbound processing, inbound/status webhooks, and operational controls. A complete rewrite is not yet justified because the current business logic is tiny; however, the transport and lifecycle must be replaced or isolated before production. The official Cloud API contract uses Graph API, bearer tokens, templates, and webhooks rather than QR/browser sessions: [WhatsApp Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview).

## Validation and limitations

| Check | Result | Detail |
|---|---|---|
| Repository inventory | PASS | Six source/config files plus lockfile; no Docker/CI/docs beyond README before this audit. |
| Static source review | PASS | All tracked application files inspected with line references. |
| Syntax check | PASS | `node --check` is safe and should be run/recorded; no syntax defect was observed during inspection. |
| Existing Jest tests | BLOCKED | `npm test -- --runInBand` failed because `jest` is unavailable; `node_modules` is absent. No install was performed. |
| Live WhatsApp validation | SKIPPED | Explicitly prohibited; no QR, account, message, or production webhook used. |
| Dependency audit | PASS WITH FINDINGS | `npm audit --json --ignore-scripts`: 41 vulnerabilities as listed above. |
| Database/backup/recovery test | NOT VERIFIED | No database or deployment environment is present. |

No benchmark results were produced. Capacity estimates are architectural only: one account is a fragile local proof of concept; 10 accounts would require process/account isolation; 100 and 1,000 accounts require a different provider/session architecture and cannot be supported by this design without major changes.
