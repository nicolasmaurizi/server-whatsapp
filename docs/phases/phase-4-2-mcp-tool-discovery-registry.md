# Phase 4.2 — MCP Tool Discovery & Registry

Phase 4.2 extends the Phase 4.1 manager with discovery only. Connected servers are queried through the installed official SDK v2.6.0 `Client.listTools(params, options)` method, which sends the protocol `tools/list` request and supports opaque cursors. No `tools/call` API is added or invoked, and tool definitions are not sent to the LLM.

## Discovery and limits

Discovery runs after successful connections and is skipped when MCP is not effective. Pagination is bounded by `AI_MCP_MAX_DISCOVERY_PAGES` (default 10, maximum 100), and each server is bounded by `AI_MCP_MAX_TOOLS_PER_SERVER` (default 50, maximum 1,000). `AI_MCP_DISCOVERY_TIMEOUT_MS` defaults to 10 seconds and is bounded to 1–120 seconds. Requests receive an `AbortSignal`; timeout and shutdown close the client transport. A 1 MB response-size guard protects the post-SDK response object; parsing limits below the SDK transport remain an SDK boundary.

Repeated or invalid cursors, pagination cycles, malformed responses, duplicate names, timeouts, oversized responses, invalid definitions, and schema limits fail that server’s discovery without publishing its partial results. Other servers retain their successful results. There is no polling, reconnection, or automatic rediscovery.

## Validation and authorization

Every tool requires a bounded name and object `inputSchema`. Descriptions, titles, annotations, and optional output schemas are treated as untrusted metadata. Schema and metadata traversal rejects unsafe prototype keys, cycles, oversized values, and excessive depth/node counts. JSON Schema is stored as data and never executed.

The existing per-server `allowedTools` list is the only authorization source. Missing or empty lists deny all tools; unknown names do not authorize anything; wildcards are not supported. Duplicate names are rejected before allowlist filtering. Identical names on different servers remain distinct because server identity is part of the registry key.

## Registry

The internal registry stores immutable entries containing `id`, `serverId`, `name`, optional descriptive metadata, and validated schemas. IDs use `mcp_<server>_<tool>` with unsafe characters normalized to underscores; long IDs receive a deterministic SHA-256 suffix and remain within 64 characters for future provider compatibility. Registry reads return defensive copies, ordering is deterministic, credentials and SDK clients are excluded, and shutdown clears the snapshot. No public registry endpoint exists.

The manager publishes discovery status separately from connection status. A connected server with zero authorized tools is marked `empty`, not ready for execution; `toolExecutionReady` is always false in this phase. Discovery failures contain only stable error codes in metadata and logs.

## Validation

Automated tests cover paginated discovery, opaque cursors, repeated cursors, page/tool limits, cancellation, malformed and duplicate tools, schema complexity, allowlist isolation, deterministic identifiers, immutable/defensive registry reads, partial failures, shutdown clearing, and disabled behavior. Tests use mocked clients and local temporary configuration only; no external MCP, LLM, or WhatsApp operation is performed.

Phase 4.3 may define the separate policy and contract required to expose selected registry entries to an LLM. It must add explicit invocation authorization, argument validation, execution timeouts, result bounds, auditing, and user-visible failure behavior; this phase deliberately provides none of those capabilities.
