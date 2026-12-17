# Security Findings

Severity reflects likely impact if this service is reachable by an untrusted network. Evidence is limited to repository inspection; no live deployment was tested.

## CRITICAL

### SEC-001 — Unauthenticated message sending

**Evidence:** `server.js:31-48` exposes `POST /send` with no authentication, authorization, tenant binding, rate limit, or audit identity. **Impact:** any reachable caller can send arbitrary messages through the linked WhatsApp account, causing abuse, data disclosure, financial/reputational damage, or account restriction. **Remediation:** require strong service authentication, scoped authorization, destination policy, quotas, idempotency, abuse monitoring, and an explicit operator approval model for high-risk sends.

### SEC-002 — Unauthenticated QR/session pairing exposure

**Evidence:** `server.js:50-63` serves the current QR to every caller; the QR is the pairing credential. **Impact:** a remote party who retrieves it can link a device/session. **Remediation:** remove public QR exposure from production, require operator authentication and short-lived one-time access, bind display to an administrative session, audit access, and expire/revoke QR state.

## HIGH

### SEC-003 — Browser sandbox disabled

**Evidence:** `server.js:12` passes `--no-sandbox` and `--disable-setuid-sandbox`. **Impact:** a browser or page compromise has a larger path to the host/container. **Remediation:** run with a correctly configured sandbox and least-privilege container/user; if unavoidable, isolate the browser in a hardened disposable worker with restricted filesystem/network permissions and documented risk acceptance.

### SEC-004 — LocalAuth session is sensitive local state without protection contract

**Evidence:** `LocalAuth` is created without a client ID or controlled data path (`server.js:10-12`); `.wwebjs_auth/` is only Git-ignored (`.gitignore:4`). **Impact:** session credentials can be lost on ephemeral hosts, copied across accounts, or exposed through filesystem backups/logging. **Remediation:** define account-scoped storage, encryption/key management, permissions, backup/restore, rotation/revocation, and single-owner locking.

### SEC-005 — Dependency attack/DoS exposure

**Evidence:** lockfile pins `whatsapp-web.js 1.32.0` with Puppeteer `18.2.1`; `npm audit --json --ignore-scripts` reported 2 critical, 16 high, 22 moderate, and 1 low findings. **Impact:** vulnerable transitive browser/archive/network packages can affect availability or integrity. **Remediation:** establish dependency policy, review advisory reachability, upgrade in an isolated branch with tests, use lockfile review/SBOM/scanning, and avoid browser automation where official API suffices. No upgrade was performed in this audit.

### SEC-006 — No transport or application authentication boundary

**Evidence:** no TLS/proxy contract, API key/JWT, authorization middleware, CORS policy, or security headers are present. **Impact:** requests and QR can be intercepted or invoked by unauthorized clients depending on deployment. **Remediation:** terminate TLS, use private network/API gateway, mTLS or short-lived tokens, strict origin policy where relevant, security headers, and secret management.

### SEC-007 — Unbounded request body and send concurrency

**Evidence:** `express.json()` has no size limit (`server.js:6`), and `/send` awaits the client without queue, timeout, concurrency cap, or rate limit (`server.js:32-47`). **Impact:** memory/CPU exhaustion and outbound abuse. **Remediation:** bounded JSON payloads, schema validation, queue/backpressure, per-tenant quotas, timeouts, circuit breakers, and idempotency.

## MEDIUM

### SEC-008 — Weak input validation and error contract

**Evidence:** only truthiness is checked (`server.js:33-37`); `number` is interpolated into a chat ID (`server.js:40-42`), while errors are generic 500 responses (`server.js:44-47`). **Impact:** malformed destinations, accidental sends, inconsistent client handling, and poor forensic context. No direct SQL/command injection is evident because there is no SQL or shell execution, but validation is still insufficient. **Remediation:** schema/type/length validation, canonical E.164 normalization, allowlists, structured safe errors, and server-side correlation IDs.

### SEC-009 — Sensitive operational data handling is undefined

**Evidence:** QR and WhatsApp errors are processed/logged (`server.js:18-21,44-46`); no redaction, retention, audit log, or privacy policy is present. **Impact:** future errors or added message logging could expose personal data/session material. **Remediation:** redact message/phone/session data, define retention and access controls, encrypt backups, and perform a privacy/legal review for applicable personal-data obligations.

### SEC-010 — No webhook authenticity/replay controls because webhook contract is absent

**Evidence:** no webhook route or signature verifier exists. **Impact:** inbound/status integration cannot safely be added by simply exposing a route. **Remediation:** require signed payload verification, timestamp/nonce replay protection, idempotent event storage, and bounded retry delivery before adding webhooks.

## LOW / INFORMATIONAL

### SEC-011 — Fixed port and no deployment security contract

**Evidence:** `index.js:3` hardcodes port `3000`; no environment configuration or deployment files exist. **Impact:** predictable but inflexible deployment, unclear binding/proxy behavior, and operational drift. **Remediation:** configuration schema with safe defaults, secret manager integration, explicit bind address, and reproducible deployment.

### SEC-012 — Platform compliance risk from unofficial WhatsApp Web automation

**Evidence:** `whatsapp-web.js` is used directly with Puppeteer (`package.json:17`, `server.js:2,10-12`). This is not the official Cloud API contract. **Impact:** behavior and account availability depend on WhatsApp Web, browser compatibility, and applicable platform terms; abusive automation can trigger restrictions. **Remediation:** use the official WhatsApp Business Platform for production messaging unless an explicitly approved, isolated use case accepts the risk. The repository README itself warns against mass spam (`README.md:32`).

## Negative findings / not observed

No hardcoded token/password/API key, SQL query, shell execution, file upload, SSRF primitive, JWT implementation, database access, or cross-tenant code was found in tracked source. This is not evidence that a deployment is safe; it reflects the very small codebase and the absence of those features.
