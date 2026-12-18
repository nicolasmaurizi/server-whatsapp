# Phase 4.1 — Configurable MCP Client Foundation

This phase adds an optional, disabled-by-default MCP client foundation using the official `@modelcontextprotocol/client` v2.6.0 package, `Client`, and `StreamableHTTPClientTransport`. It performs protocol initialization and metadata capture only; it does not discover or execute tools.

## Configuration and security

MCP is effective only when `AI_AUTO_REPLY_ENABLED=true` and `AI_MCP_ENABLED=true`. The defaults are `AI_MCP_CONFIG_FILE=./config/mcp.json`, `AI_MCP_CONNECTION_TIMEOUT_MS=10000`, and `AI_MCP_MAX_SERVERS=5`. The active JSON file is ignored and never created by the application; `config/mcp.example.json` is the safe template.

Only `streamable-http` is accepted. HTTPS is required except for loopback HTTP. Bearer authentication references an environment variable through `tokenEnv`; tokens are not stored in JSON or metadata. `allowedTools` is an explicit deny-by-default list. This phase does not call `tools/list` or `tools/call`.

## Lifecycle and validation

The bounded UTF-8 JSON file is read only when MCP is effective. Servers connect independently with a timeout and safe failure metadata; one failure does not prevent other configured servers or the WhatsApp application from starting. There is no automatic reconnection. Shutdown closes established clients. Automated tests use no external MCP server, LLM provider, or WhatsApp account.

Tool discovery and registration are intentionally deferred to Phase 4.2; no MCP tools are listed or called by this phase.
