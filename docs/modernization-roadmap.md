# Modernization Roadmap

The recommendation is **Option B — incremental modernization**, with **Option D — official Cloud API migration** as the production target. Option A is acceptable only as a short-lived private proof of concept. Option C should be reserved for a scale/compliance requirement that justifies independent service ownership.

## Option assessment

| Option | Effort | Benefits | Main risks / decision |
|---|---|---|---|
| A. Maintain | Low initially | Fastest to keep a local one-account demo | Does not solve auth, session safety, recovery, scale, or compliance; not suitable for production. |
| B. Incremental modernization | Medium-high | Reuses small HTTP/business surface while reducing risk in stages | Requires temporary dual paths and careful contract migration; recommended. |
| C. Redesign as independent service | High | Clear ownership, provider abstraction, queueing, multi-tenancy, operations | Overbuilding risk if requirements remain one account; revisit after workload evidence. |
| D. Cloud API migration | Medium-high | Official operations model, webhooks, templates, better operational fit | Requires Meta business setup, token/phone migration, template/policy changes, and feature-gap handling. Recommended production provider. |

## Phases and approval gates

### Phase 1 — Safety baseline and contract definition

**Complexity:** Medium. **Dependencies:** none. Define threat model, tenant/account model, API version, message/event schema, error model, retention, RTO/RPO, rate limits, and Cloud API eligibility. Add non-invasive checks in a development branch only after approval.

**Acceptance criteria:** approved threat model and API contract; no public QR/send exposure in deployment design; explicit capability matrix; dependency remediation plan; test environment and rollback plan documented.

**Gate 1:** product/security approval before any runtime refactor or dependency update.

### Phase 2 — Isolate current Web adapter

**Complexity:** Medium-high. **Dependencies:** Phase 1. Move client lifecycle behind an adapter; make account ID/session directory explicit; add connection state, auth failure/disconnect events, bounded input, authentication middleware, rate limits, timeouts, graceful shutdown, health/readiness, structured redacted logs, and single-owner locking.

**Acceptance criteria:** one controlled account can restart without unintended duplicate sends; QR is admin-only and expires; disconnect/auth failure is observable; tests cover lifecycle failures; no secrets or message contents appear in logs.

**Gate 2:** security review and controlled staging validation; no live production account without written risk acceptance.

### Phase 3 — Durable messaging core

**Complexity:** High. **Dependencies:** Phase 1 and 2. Add account/message/event persistence, transactional outbox, durable queue, idempotency, retry/backoff, dead-letter handling, inbound normalization, and webhook delivery.

**Acceptance criteria:** restart/network failure tests preserve accepted intents; duplicate provider events are harmless; queue backpressure is bounded; audit trail links tenant/account/request/event IDs.

**Gate 3:** reliability review with failure-injection evidence and backup/restore test.

### Phase 4 — Cloud API adapter and migration pilot

**Complexity:** High. **Dependencies:** Phase 1-3 plus Meta business credentials/approval. Implement Graph API calls, secure token handling, webhook verification/replay defense, templates and supported message types, status mapping, and a pilot account.

**Acceptance criteria:** staging contract tests pass; token rotation/runbook exists; webhook retries and deduplication work; pilot meets delivery/error SLOs; feature gaps and consent/template requirements are signed off.

**Gate 4:** compliance/product approval to migrate a real business number; explicit rollback and coexistence plan.

### Phase 5 — Scale and deprecate the browser bridge

**Complexity:** Medium-high after Phases 3-4. Add horizontal workers, account leases/partitioning, autoscaling based on queue/latency, load tests, cost model, and Web adapter deprecation.

**Acceptance criteria:** measured results for 1, 10, 100 accounts; no claim for 1,000 until a dedicated capacity test; SLOs, alerts, and runbooks are exercised; browser adapter is disabled by default.

**Gate 5:** production readiness review and explicit approval for each scale tier.

## Technical risks and mitigations

| Risk | Mitigation |
|---|---|
| Unofficial Web automation/account restriction | Cloud API migration; Web only as isolated exception with policy review. |
| Session corruption/loss | Account-scoped encrypted storage, owner lease, backup/restore, revoke/re-pair runbook. |
| Duplicate messages | Idempotency keys, outbox, provider message IDs, deduplicated event table, documented at-least-once semantics. |
| Provider capability mismatch | Capability registry and adapter contract tests; reject unsupported operations explicitly. |
| PII/session leakage | Redaction, encryption, least privilege, retention/deletion controls, audit access. |
| Dependency vulnerabilities | Lockfile/SBOM scan in CI, staged upgrades, reachability review, browser isolation. |
| Overbuilding | Gate each phase on measured requirements and approval; do not select infrastructure products prematurely. |

## Required next implementation phase

The next phase should be Phase 1 only: approve the service contract, threat model, compliance direction, and Cloud API eligibility. No implementation should begin until that gate is explicitly approved. The current repository does not provide evidence for production traffic, multi-account capacity, or reliable message delivery.
