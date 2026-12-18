# Phase 4.6 — Final MCP Security, Reliability and Integration Audit

## Executive summary

The cumulative MCP implementation was audited across configuration, discovery, registry, provider integration, execution policy, argument validation, official SDK invocation, continuation, demo transport, lifecycle, logging, dependency integrity, and regression behavior. The local protocol and end-to-end workflows pass. Four narrow corrections were applied during this audit: unsafe argument-key rejection, MCP configuration symlink rejection, malformed demo URL handling, and sequential-batch compatibility with a concurrency limit of one.

## Scope and methodology

The audit inspected the actual CommonJS source, lockfiles, tests, startup/shutdown paths, and standalone demo. It used the official MCP v2 client/server SDKs over loopback, deterministic mocked LLM/WhatsApp boundaries, ephemeral ports, `npm ls`, both audit modes, syntax checks, and the existing Jest suites. No external MCP server, LLM provider, WhatsApp session, operator `.env`, or local knowledge document was accessed.

## Findings

### Medium — unsafe argument keys were not explicitly rejected

Affected component: `MCPArgumentValidator`.

Arguments containing `__proto__`, `constructor`, or `prototype` could reach a permissive JSON Schema. Although JSON parsing and Ajv reduce prototype-pollution risk, the application requirement is explicit rejection. The validator now recursively rejects unsafe keys before Ajv validation. Regression coverage was added.

Residual risk: schema and argument processing still occur after the SDK has parsed the JSON response; resource exhaustion below that boundary remains an SDK/runtime concern.

### Medium — configured MCP files could be symlinks

Affected component: MCP configuration loader.

The relative-path containment check did not prevent a symlink inside the application directory from pointing elsewhere. The loader now uses `lstat` and rejects symbolic links before reading. This preserves the existing active-file-ignore behavior and prevents an unexpected file source.

Residual risk: operators control the local filesystem and must protect the repository and configuration directory.

### Low — malformed demo request URLs could throw before a bounded response

Affected component: standalone demo HTTP wrapper.

The route parser now catches malformed URL/Host combinations and returns HTTP 400 instead of allowing a synchronous request-handler exception.

### Low — sequential batch execution conflicted with concurrency limit one

Affected component: execution budget.

The budget previously reserved an entire sequential batch against the simultaneous-concurrency limit. A valid batch could be rejected when `AI_MCP_MAX_CONCURRENT_TOOL_EXECUTIONS=1`, despite calls being executed one at a time. Global simultaneous execution remains enforced by the executor; the budget now limits call count and duration without confusing batch size with concurrency.

## Authorization and injection review

Execution requires effective AI and MCP flags, explicit execution enablement, a nonempty authorized chat allowlist, registry membership, current connected-server mapping, server allowlist membership, and an enabled `read-only` per-tool policy. LLM-provided server IDs and names are checked against trusted registry mappings. Failed batch preflight performs zero executions. Remote annotations do not grant permission, and read-only labels do not prove remote immutability.

WhatsApp messages, knowledge documents, tool descriptions, annotations, schemas, results, and provider arguments are treated as untrusted data. The tool-grounding prompt is best effort only; authorization and execution limits are enforced in application code. Additional model-proposed rounds are rejected, and tool results remain `tool` messages rather than system instructions.

## Transport, credentials, and disclosure

Configured remote MCP URLs require HTTPS except loopback HTTP. The official SDK defaults to same-origin redirect handling. Bearer tokens are sourced from environment variables and are excluded from metadata and diagnostics. The demo server binds to loopback, uses official Host/Origin guards, requires bearer authentication by default, applies a 64 KiB request limit, and does not log Authorization headers.

The existing root `/send` and `/qr` endpoints remain unauthenticated legacy HTTP endpoints. This is a pre-existing deployment risk and remains a production blocker unless protected by an external boundary or a later authentication phase. No Phase 4 change exposes a public registry or adds another administrative endpoint.

Operational MCP diagnostics contain only sanitized identifiers, status, duration, and error categories. Raw arguments, tool results, prompts, knowledge documents, provider bodies, and credentials are not logged by the MCP execution path.

## Protocol and integration validation

The actual official MCP client communicates with the actual standalone Noventia server over loopback Streamable HTTP. Tests cover initialization, discovery, all five tools, unknown records, zero stock, invalid arguments, authentication failures, Host/Origin failures, request-size limits, and shutdown.

The cross-package test starts the real demo server, initializes the root MCP manager, discovers `check_stock`, validates and executes it through the official SDK, supplies the result to a mocked LLM continuation, and verifies exactly one simulated WhatsApp response. No external service is contacted.

## Dependency audit

Root direct dependencies include the exact official MCP client `2.6.0` and exact `ajv 8.20.0`; no unrelated dependency updates were performed during this audit. Root audit counts remain 35 total: 21 moderate, 13 high, 1 critical; production-only remains 19: 5 moderate, 13 high, 1 critical.

The demo package uses exact `@modelcontextprotocol/server 2.6.0`, `@modelcontextprotocol/node 2.1.3`, `zod 4.6.7`, and test-only `@modelcontextprotocol/client 2.6.0` and `jest 30.5.2`. Its audit reports 18 moderate vulnerabilities in the full tree and 0 production vulnerabilities. No critical or high demo vulnerability was reported.

No `npm audit fix` operation was performed. The root production vulnerabilities are inherited transitives, primarily from the existing WhatsApp/Puppeteer chain, and remain visible release risks.

## Test and release gates

- Functional correctness: PASS.
- MCP protocol interoperability: PASS locally with the official SDK.
- Authorization and execution safety: PASS for covered controls.
- Credential protection: PASS for MCP/demo paths; legacy unauthenticated HTTP endpoints remain a blocker for public exposure.
- Dependency integrity: PASS with documented audit findings.
- Regression coverage: PASS — root 31 suites, 129 tests; demo 7 tests passed.
- Repository hygiene: PASS — runtime artifacts, credentials, sessions, demo `.env`, and `node_modules` are ignored.
- Production security: NOT READY.
- Live external validation: DEFERRED by scope; no external service was contacted.

Development-release assessment: suitable for a controlled local/development release with execution disabled by default and explicit operator configuration. Production assessment: not approved because of inherited dependency vulnerabilities, unauthenticated legacy endpoints, absence of live provider/MCP/WhatsApp validation, and the inherent trust boundary of remote read-only declarations.

## Remaining limitations and Phase 4.7 recommendation

Remote cancellation cannot prove that a remote server stopped processing. Response limits begin after SDK parsing. The demo is stateless and fictional. No durable compliance audit ledger exists. Phase 4.7 should focus on deployment-boundary authentication for legacy HTTP endpoints, production observability, controlled live validation, and a deliberate remediation plan for dependency vulnerabilities; it should not enable mutation tools by default.
