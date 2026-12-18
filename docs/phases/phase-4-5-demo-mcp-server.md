# Phase 4.5 — Standalone Demonstration MCP Server

Phase 4.5 adds an optional application under `examples/mcp-demo-server`. It is independently installable and runnable, has its own manifest and lockfile, and imports no private WhatsApp application internals.

## Official SDK and architecture

The server uses exact `@modelcontextprotocol/server@2.6.0` with `@modelcontextprotocol/node@2.1.3` and `zod@4.6.7`. The official v2 `createMcpHandler` creates a fresh `McpServer` per request, and `toNodeHandler` mounts it on Node HTTP with `responseMode: 'json'`. Official loopback Host and Origin guards are applied before authentication and handler dispatch. No legacy SSE transport is used.

The server binds to loopback by default, requires bearer authentication by default, limits request bodies to 64 KiB, and closes the handler and HTTP socket idempotently. Authentication is checked on every endpoint request; tokens are never logged. Unauthenticated mode is only for isolated local development.

## Dataset and tools

The local dataset contains fictional Empresa Noventia products NV-482, NV-731, NV-215, NV-900, and NV-640, plus fictional orders DEMO-1001 through DEMO-1003. It is not loaded from `knowledge/` and contains no real customer or payment data.

The five read-only tools are `search_products`, `get_product`, `get_price`, `check_stock`, and `get_order_status`. Zod schemas bound strings, limits, identifiers, and output structures. Unknown products and orders return explicit not-found tool errors; zero stock returns `OUT_OF_STOCK`. Tool annotations are descriptive and are not authorization controls.

## Client configuration

`config/mcp.noventia.example.json` is the version-controlled root client example. Copy it to the ignored `config/mcp.json` only when configuring a local deployment. Set `MCP_NOVENTIA_TOKEN` to the same secret as the demo server’s `MCP_DEMO_TOKEN`. Do not overwrite an existing operator configuration.

The root execution flags remain manually configured and disabled by default. Execution also requires a nonempty authorized chat allowlist. The root WhatsApp application and the demo server are started as separate processes.

## Validation

The demonstration tests use ephemeral loopback ports and the actual official MCP client. They cover configuration, authentication, Host/Origin protection, initialization, discovery, all five tools, invalid arguments, unknown records, zero stock, request limits through the SDK handler, and shutdown. The root integration test starts the real local demo server, discovers and invokes `check_stock` through the existing MCP client, feeds the result to a mocked LLM continuation, and verifies exactly one simulated WhatsApp reply.

No external service, real WhatsApp session, external LLM, database, or operator knowledge document is used. Demo dependency audit results are reported separately from the root application audit.

Phase 4.6 may add controlled operator-facing validation or observability, but must preserve the local-only defaults, explicit execution policies, and read-only scope.
