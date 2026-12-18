# Phase 4.3 — Provider-Independent LLM Tool Calling

Phase 4.3 connects the authorized Phase 4.2 registry to the existing OpenAI-compatible Chat Completions request path. It advertises validated, allowlisted registry entries and normalizes provider proposals, but it deliberately does not authorize arguments, execute MCP tools, send tool results, or issue a second LLM request.

## Activation and architecture

The AutoReplyService receives the existing MCP manager as an internal registry source. Tools are advertised only when AI automatic replies and effective MCP are enabled, the manager has connected servers, discovery has succeeded, and at least one authorized registry entry exists. Incoming WhatsApp text, knowledge documents, and LLM-generated text cannot add tools or trigger discovery.

The adapter converts registry entries to the standard OpenAI-compatible shape:

```json
{
  "type": "function",
  "function": {
    "name": "mcp_inventory_check_stock",
    "description": "Check stock",
    "parameters": { "type": "object" }
  }
}
```

The provider-facing function name is deterministic and separate from the internal registry ID. The adapter rejects collisions, invalid schemas, oversized definitions, and catalogs exceeding 100 tools or 200,000 serialized bytes. It preserves the validated input schema without fabricating fields.

## Requests and responses

When a non-empty authorized catalog is present, the provider sends `tools` and `tool_choice: "auto"`. Text-only requests omit both fields and retain the existing system prompt, context, token, temperature, timeout, and cancellation behavior. No provider-specific Groq behavior is embedded in the generic service.

Normal text responses retain the existing `{ text, provider, model, usage, ... }` contract. Tool proposals are normalized into an internal deferred result:

```json
{
  "type": "tool_calls",
  "calls": [{
    "callId": "call_123",
    "toolId": "mcp_inventory_check_stock",
    "serverId": "inventory",
    "toolName": "check_stock",
    "arguments": { "product_code": "NV-482" }
  }]
}
```

Provider names, call IDs, argument JSON, known registry mappings, duplicate IDs, call count, mixed content, finish reasons, and argument size are validated. Arguments remain untrusted and are not validated against the input schema until Phase 4.4.

## WhatsApp safety boundary

`AutoReplyService` returns `deferred_tool_calls` and releases its concurrency and per-chat state. It never sends proposals, arguments, or raw JSON to WhatsApp. It does not execute a tool, invent a result, retry malformed proposals, or make another LLM request. Provider rejection of tool parameters remains a sanitized provider failure; there is no weaker text-only retry after tool advertisement.

## Security and limitations

Registry entries are defensive copies and do not expose clients or credentials. Remote descriptions and schemas remain untrusted metadata. Tool annotations do not affect authorization. The provider capability is assumed only when the configured model accepts the standard tool parameters; live capability probing is not performed.

Tests use deterministic mocks only. No external provider, MCP server, WhatsApp session, or real message is contacted. Phase 4.4 must add explicit authorization, schema-based argument validation, execution timeouts, MCP invocation, result bounds, auditing, and safe tool-result continuation before any proposal can produce an external action.
