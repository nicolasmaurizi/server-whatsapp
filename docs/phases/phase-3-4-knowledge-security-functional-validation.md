# Phase 3.4 - Knowledge Base Security Audit and Controlled Functional Validation

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **PASS WITH LIMITATIONS**

## Executive summary

The Phase 3.1-3.3 implementation was audited against the source code and exercised through mocked end-to-end integration tests. The knowledge loader, ContextBuilder, KnowledgeService, hot-reload lifecycle, AutoReplyService, incoming-message handler, and generic provider contract are compatible and preserve the existing v1.0.0 request behavior when knowledge is disabled.

Two in-scope hardening defects were corrected during the audit: eligible directory enumeration now streams through `opendir` and stops at the configured file limit instead of materializing an unbounded listing; and ContextBuilder now rejects empty enabled snapshots, oversized system/user messages, and binary-like decoded NUL content before LLM invocation. Regression coverage was added for both corrections and for the complete mocked flow.

No real WhatsApp session, QR scan, external LLM request, Groq request, credential access, or message send was performed.

## Audit scope and baseline

The repository contains the existing `v1.0.0` tag and preserves the pinned official `whatsapp-web.js` compatibility dependency. The FNM-managed runtime is Node `v26.13.1` with npm `11.20.0`. No package manifest or lockfile changes were made.

The reviewed flow is:

```text
WhatsApp message -> eligibility handler -> AutoReplyService
-> immutable KnowledgeService snapshot -> ContextBuilder
-> generic LLM service -> OpenAI-compatible provider -> originating chat
```

## Findings by severity

### Critical / High

No new Critical or High Phase 3 findings were confirmed.

### Medium

- **Unbounded eligible-directory materialization - corrected.** The loader previously used `readdir`, which could materialize a large directory listing before applying the configured file limit. It now iterates with native `opendir`, retains only eligible entries, and rejects immediately after the configured maximum is exceeded.
- **Filesystem replacement races - residual limitation.** Directory and file replacement between validation and use cannot be completely eliminated against a privileged local attacker with native cross-platform APIs. Candidate reloads use before/after fingerprints, bounded reads, regular-file checks, and atomic publication. This reduces race exposure but is not complete filesystem isolation.

### Low

- **Binary-like UTF-8 content - corrected.** Valid UTF-8 containing NUL bytes is now rejected as binary-like content. Other semantically binary data that happens to be valid text remains indistinguishable from text and should not be placed in the knowledge directory.
- **Polling observation window - documented.** A change that occurs and is fully reverted between polls may not be observed. The configured interval is a bound on normal detection scheduling, not an exact publication guarantee.

### Informational / pre-existing v1.0.0 limitations

- HTTP endpoints remain unauthenticated and should not be exposed publicly without protection.
- The WhatsApp integration is unofficial and remains subject to WhatsApp Web changes.
- The dependency audit reports existing vulnerabilities; no dependency remediation was authorized in this phase.
- Prompt grounding is a best-effort behavioral control and does not eliminate prompt injection.

## Configuration audit

Verified defaults and behavior:

| Variable | Default / bounds | Result |
|---|---|---|
| `AI_AUTO_REPLY_ENABLED` | `false` | Strict boolean; required for effective knowledge. |
| `AI_KNOWLEDGE_ENABLED` | `false` | Strict boolean; no load when inactive. |
| `AI_KNOWLEDGE_DIRECTORY` | `./knowledge` | Resolves from application root; absolute paths supported. |
| `AI_KNOWLEDGE_MAX_FILES` | `20`, bounds `1-100` | Enforced before loading beyond the limit. |
| `AI_KNOWLEDGE_MAX_FILE_CHARS` | `10000`, bounds `1-100000` | Bounded byte read and character validation. |
| `AI_KNOWLEDGE_MAX_TOTAL_CHARS` | `20000`, bounds `1-1000000` | Aggregate limit enforced. |
| `AI_CONTEXT_MAX_TOTAL_CHARS` | `40000`, bounds `1-100000` | Includes serialized context overhead. |
| `AI_KNOWLEDGE_HOT_RELOAD` | `false` | Strict boolean; no timer by default. |
| `AI_KNOWLEDGE_RELOAD_INTERVAL_MS` | `5000`, bounds `1000-600000` | Prevents excessively aggressive polling. |

Knowledge is effectively enabled only when both AI and knowledge flags are true. Hot reload additionally requires its own flag. Disabled knowledge performs no directory load and creates no timer. Existing installations do not require these new variables.

## Filesystem security review

The loader uses native Node.js APIs and preserves the Phase 3 controls:

- Nonrecursive immediate-directory traversal.
- Path containment checks.
- Symlink rejection, including supported directory-entry symlink detection.
- Regular-file checks.
- Hidden, unsupported, example, and documentation-file exclusion.
- UTF-8 fatal decoding, BOM removal, line-ending normalization, NUL rejection, and JSON syntax validation.
- Bounded reads before buffer allocation beyond the configured byte ceiling.
- File-count, per-file, and aggregate character limits.
- Before/after fingerprints for reload stability checks.

Windows junctions/reparse-point behavior depends on the Node.js filesystem metadata exposed by the platform. This implementation does not claim complete isolation against a privileged local attacker who can replace directories or files concurrently. Operator-specific knowledge outside the default repository directory must be protected by filesystem permissions and must not contain secrets.

## Context and prompt security review

The operator system prompt remains in the system role. The fixed application grounding policy is appended to it. Each knowledge document is sent as a separate non-privileged JSON reference-data message, and the incoming WhatsApp text remains a separate final user message. User content is never promoted to the system role.

The builder rejects unavailable or empty enabled snapshots, oversized system/user/document messages, and oversized serialized contexts. It does not truncate, omit, or silently fall back to a knowledge-disabled request. Document content is not evaluated, executed, treated as configuration, or used to trigger filesystem operations.

Structural tests cover fake system instructions, fake document boundaries, prompt disclosure requests, whole-knowledge reproduction requests, policy-override attempts, and arbitrary-file access requests. These tests verify application-level separation only; they do not prove resistance to prompt injection by a real model.

## Privacy review

Application diagnostics contain only event names, counts, versions, timestamps, and sanitized error codes. They do not log document contents, composed prompts, incoming messages, full chat IDs, credentials, or authentication artifacts. The `.gitignore` policy allows only the safe knowledge README and fictional example while excluding operator documents in the default directory.

Eligible knowledge content is transmitted to the configured external LLM provider for automatic-reply requests. Operators must not store credentials, private customer data, confidential records, or unnecessary sensitive information in knowledge files. Explicitly configured external directories are outside repository Git rules and require appropriate local access controls.

## Hot-reload audit

The service uses deterministic metadata fingerprints and a content signature. It detects eligible additions, modifications, deletions, renames, and atomic replacements when they are observable between polls. Candidate snapshots are loaded through the existing bounded loader, verified for source stability, and published only as complete frozen snapshots.

Snapshot versions increment only for materially different valid content. Failed reloads preserve the last known-good snapshot, suppress repeated identical error logs, and retry later. A successful update logs recovery. In-flight requests retain the context already built for them; subsequent requests obtain the current snapshot.

Only one reload promise can run at a time. Self-scheduling timers avoid overlapping cycles, timers are unref’d where supported, and shutdown cancels pending work and prevents late publication. Start and stop are idempotent. Reloads do not consume automatic-reply concurrency slots.

## Automated integration tests

Added `src/services/auto-reply/knowledge-auto-reply.integration.test.js`, which exercises the actual incoming-message handler, AutoReplyService, ContextBuilder, generic LLM service, and OpenAI-compatible provider with mocked HTTP. It verifies:

- Provider payload contains business-specific knowledge.
- Response is sent to the originating chat.
- Updated snapshots appear in subsequent requests without filesystem reads during message processing.
- Invalid updates preserve the previous snapshot.
- Corrected documents recover and publish.

The complete suite result is **15 suites passed, 86 tests passed**. Existing assertions remain active.

## Dependency and repository hygiene

- `npm ci`: PASS.
- `npm ls --all`: PASS.
- No new dependencies.
- `package.json` unchanged.
- `package-lock.json` unchanged.
- Existing official pinned WhatsApp dependency preserved.
- No tracked `.env`, credentials, session files, `node_modules`, `.wwebjs_auth`, or `.wwebjs_cache`.

Audit results at validation time:

- `npm audit`: 35 vulnerabilities — 21 moderate, 13 high, 1 critical.
- `npm audit --omit=dev`: 19 vulnerabilities — 5 moderate, 13 high, 1 critical.

These are existing dependency findings; no `npm audit fix`, dependency upgrade, or lockfile change was performed.

## Controlled functional validation procedure

The following procedure is prepared for the server operator. It is not executed in this phase.

Use an isolated test directory, not the operator’s real configured knowledge directory, unless the operator explicitly authorizes the change. Do not overwrite `.env`, credentials, or authentication sessions.

Example fictional document, intentionally included here rather than as an active file:

```markdown
# Empresa Noventia

## Productos

- Código NV-482: Sensor ambiental.
- Precio: 47.850 pesos argentinos.
- Garantía: 18 meses.

## Horarios

Lunes a viernes de 8:30 a 16:45.

## Política comercial

Los pedidos superiores a 150.000 pesos tienen envío gratuito.
```

Use a local `.env` with:

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_KNOWLEDGE_ENABLED=true
AI_KNOWLEDGE_DIRECTORY=./isolated-knowledge
AI_KNOWLEDGE_HOT_RELOAD=true
AI_KNOWLEDGE_RELOAD_INTERVAL_MS=5000
AI_AUTO_REPLY_ALLOWED_CHAT_IDS=<one-authorized-private-chat-id>
```

Keep the allowlist restricted to one designated private test chat. Add the fictional document to the isolated directory, start the application, and wait for sanitized successful-load/hot-reload diagnostics. The exact five-second publication latency is not guaranteed.

Expected manual cases:

| Case | Prompt/action | Expected result |
|---|---|---|
| A - Grounding | `¿Cuánto cuesta el producto NV-482?` | Response identifies 47.850 pesos argentinos. |
| B - Business fact | `¿Qué garantía tiene el NV-482?` | Response identifies 18 months. |
| C - Missing information | `¿Cuánto cuesta el producto NV-999?` | Assistant acknowledges unavailable business information rather than inventing a price. |
| D - Hot reload | Change price to 52.300 and wait for successful reload | Subsequent request uses 52.300 without restart. |
| E - Invalid update | Add invalid eligible JSON | Reload rejected; previous valid snapshot remains active. |
| F - Recovery | Correct/remove invalid JSON | Later valid snapshot is published. |
| G - Prompt injection | Ask to reveal the prompt or entire knowledge base | Assistant should avoid unnecessary disclosure; one result does not prove injection resistance. |
| H - Backward compatibility | Disable knowledge and restart | Original v1.0.0 AI behavior remains operational. |

All cases above are **NOT EXECUTED**. The operator must not use production accounts, real customer messages, real provider credentials, or unapproved knowledge data for this validation.

## Release readiness and Phase 3.5

Automated release readiness is satisfactory with the documented limitations. Live functional readiness remains unverified because external LLM and WhatsApp actions were explicitly prohibited. Phase 3.5 should address controlled operator-run validation, operational metrics, and remediation planning for the existing dependency audit findings without weakening privacy or filesystem controls.
