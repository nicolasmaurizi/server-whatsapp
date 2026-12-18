# Noventia demonstration MCP server

This is an optional, standalone local MCP server. It uses the official `@modelcontextprotocol/server` v2.6.0 SDK with `@modelcontextprotocol/node` v2.1.3 and Streamable HTTP. Its dataset is fictional and independent from the root application knowledge base.

## PowerShell startup

```powershell
cd C:\repos\server-whatsapp\examples\mcp-demo-server
npm ci
Copy-Item .env.example .env
notepad .env
npm start
```

Set a nonempty `MCP_DEMO_TOKEN` before starting. The server binds to `127.0.0.1:3100/mcp` by default and does not expose a public interface. `MCP_DEMO_AUTH_ENABLED=false` is only suitable for isolated local development.

Run tests with:

```powershell
npm test
npm audit
npm audit --omit=dev
```

## Tools

- `search_products`: bounded case-insensitive product search.
- `get_product`: product details.
- `get_price`: numeric ARS price.
- `check_stock`: stock and `IN_STOCK`/`OUT_OF_STOCK` status.
- `get_order_status`: fictional `DEMO-*` order status.

All tools are deterministic, read-only, and use fictional records. They do not access databases, files, external HTTP services, customers, addresses, credentials, or payment data.

## Root client configuration

Copy the version-controlled example `config/mcp.noventia.example.json` to the ignored root file `config/mcp.json`, then set `MCP_NOVENTIA_TOKEN` in the root application environment to the same value as `MCP_DEMO_TOKEN`. Do not overwrite an existing operator configuration.

For the root WhatsApp application, configure the flags manually and keep the authorized chat allowlist nonempty:

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_MCP_ENABLED=true
AI_MCP_EXECUTION_ENABLED=true
AI_MCP_MAX_TOOL_CALLS=3
AI_MCP_MAX_TOOL_ROUNDS=1
AI_AUTO_REPLY_ALLOWED_CHAT_IDS=authorized@c.us
```

Start the root application separately from its repository directory. No live WhatsApp session or external LLM is required for the automated tests.

## Security notes

Host and Origin validation use the official Node SDK guards. Bearer comparison is constant-time when lengths match, requests are bounded, and shutdown closes the official handler. Read-only annotations are descriptive metadata, not authorization; the root client policy remains authoritative. This server is a demonstration fixture, not a production business service.
