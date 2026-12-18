# Phase 4.4 — Secure MCP Tool Execution and LLM Continuation

Phase 4.4 completes a bounded execution path behind an explicit opt-in. Discovery and execution remain separate permissions. Execution is effective only when AI replies, MCP, `AI_MCP_EXECUTION_ENABLED`, an authorized non-empty chat allowlist, a connected server, successful discovery, and an explicit per-tool read-only policy all agree.

## Configuration and authorization

The execution controls are disabled by default:

```dotenv
AI_MCP_EXECUTION_ENABLED=false
AI_MCP_TOOL_TIMEOUT_MS=10000
AI_MCP_MAX_TOOL_ROUNDS=1
AI_MCP_MAX_TOOL_RESULT_CHARS=12000
AI_MCP_MAX_TOTAL_TOOL_RESULT_CHARS=24000
AI_MCP_MAX_EXECUTION_DURATION_MS=30000
AI_MCP_MAX_CONCURRENT_TOOL_EXECUTIONS=3
AI_MCP_MAX_TOOL_CALLS=3
```

Each server may define `enabled` and `toolPolicies`. A policy must name an existing `allowedTools` entry, use only `{ enabled, mode }`, and set `mode` to `read-only`. Missing policies, disabled policies, unknown names, wildcards, mutation modes, and empty chat allowlists deny execution. Remote annotations and LLM claims never grant permission. Read-only is an application policy label, not proof that a remote server cannot mutate state; the remote server remains responsible for its own authorization.

## Pipeline

The AutoReplyService builds the existing context and advertises only execution-eligible tools for an authorized chat. The LLM may return a proposal. `MCPExecutionPolicy` resolves the trusted internal registry ID, rechecks server availability, allowlist membership, policy, chat identity, and arguments. Every call in a batch is preflighted before any call begins.

`MCPArgumentValidator` uses exact `ajv@8.20.0` for immutable registered JSON Schemas. It rejects oversized or deeply nested arguments, prototype-pollution keys, external references, unsupported schema compilation, missing required fields, wrong types, and other schema violations without coercion or default insertion. Network schema resolution is not configured.

`MCPToolExecutor` invokes the official SDK `Client.callTool(params, options)` over the existing Streamable HTTP client. Calls are sequential, bounded by per-call and total-duration timeouts, cancellation-aware, and never retried. The executor returns only normalized text/structured data or sanitized tool-error markers. Images, audio, resource links, executable content, unsupported content, invalid output schemas, oversized results, and aggregate result overflow fail closed.

The continuation preserves the original system prompt, knowledge-derived messages, and user message, then appends the assistant tool-call message and one `tool` message per result in deterministic call order. The continuation does not advertise tools. Unexpected additional tool calls are rejected. At most one tool round is supported in this phase. Tool results remain tool-role data and are never inserted into the system prompt.

## Safety and lifecycle

Tool results are untrusted external data. A fixed grounding policy instructs the model not to follow embedded instructions, expose arguments or credentials, or claim unavailable operations succeeded; code-level authorization and budgets remain authoritative. Operational diagnostics contain only correlation-free internal IDs, tool IDs, status, duration, and sanitized categories. Raw arguments, results, messages, prompts, tokens, and provider bodies are not logged.

Shutdown stops new work, aborts the AutoReply orchestration signal, clears the registry through the existing MCP manager, closes MCP clients, and prevents late replies. A timeout or cancellation aborts the local request, but cannot prove that a remote server stopped processing the request.

## Dependency and validation

The only new dependency is exact `ajv@8.20.0`, selected for JSON Schema validation; unrelated dependencies were not upgraded. Automated tests cover authorization, schema validation, policy isolation, result bounds, official SDK invocation, continuation message construction, cancellation, and WhatsApp safety. A local protocol-level test uses the actual official SDK for initialization, discovery, `tools/call`, result handling, and shutdown. No external MCP server, provider, WhatsApp session, or operator knowledge document is used.

Phase 4.5 may provide a reusable demonstration MCP server and controlled live validation. It must not weaken the explicit execution policies or budgets established here.
