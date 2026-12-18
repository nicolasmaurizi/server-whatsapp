# Integración MCP

## Concepto

MCP es opcional. `MCPManager` carga un JSON local, conecta múltiples servidores Streamable HTTP con el SDK oficial, descubre herramientas paginadas y publica un registro inmutable. Cada herramienta conserva la identidad del servidor y pasa límites de nombre, schema, metadata y complejidad.

## Configurar un servidor externo

Copie un ejemplo a la configuración local ignorada:

```powershell
Copy-Item config/mcp.example.json config/mcp.json
```

Ejemplo ficticio:

```json
{
  "mcpServers": {
    "inventory": {
      "enabled": true,
      "transport": "streamable-http",
      "url": "https://mcp.example.invalid/inventory",
      "auth": { "type": "bearer", "tokenEnv": "MCP_INVENTORY_TOKEN" },
      "allowedTools": ["check_stock"],
      "toolPolicies": {
        "check_stock": { "enabled": true, "mode": "read-only" }
      }
    }
  }
}
```

Defina `MCP_INVENTORY_TOKEN` solo en el entorno del proceso. Para endpoints remotos use HTTPS; HTTP está reservado a loopback en la configuración del cliente. El config loader rechaza symlinks, rutas fuera de la aplicación, tokens ausentes, allowlists inválidas y políticas no explícitas.

## Discovery y ejecución

Discovery requiere AI y `AI_MCP_ENABLED=true`. La ejecución requiere además `AI_MCP_EXECUTION_ENABLED=true`, `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` no vacío y una policy `read-only` para cada herramienta. La cadena es:

```text
MCP client -> discovery -> immutable registry -> provider adapter
-> execution policy -> Ajv arguments -> budget -> official callTool
-> bounded result normalization -> one LLM continuation
```

Los budgets limitan llamadas, rounds, duración, concurrencia, páginas, herramientas y caracteres de resultados. Los resultados no normalizados no se envían a WhatsApp.

Una policy `read-only` es una decisión local basada en configuración y metadata remota. No garantiza técnicamente que un servidor remoto no mute estado. Los resultados y schemas remotos son no confiables.

## Servidor Noventia local

```powershell
cd examples/mcp-demo-server
npm ci
Copy-Item .env.example .env
# Editar .env: MCP_DEMO_TOKEN=token-ficticio-local
npm start
```

Luego configure el root con `config/mcp.noventia.example.json` copiado a `config/mcp.json` y el mismo token en `MCP_NOVENTIA_TOKEN`. Ofrece `search_products`, `get_product`, `get_price`, `check_stock` y `get_order_status`; los registros son ficticios y de solo lectura.

## Troubleshooting

- **No se descubre nada:** confirme AI, `AI_MCP_ENABLED`, ruta relativa y JSON válido.
- **Conexión rechazada:** verifique que el servidor esté escuchando, URL/path y timeout.
- **401:** compare el nombre `tokenEnv` con la variable del proceso; no ponga el token en JSON.
- **Herramienta no ejecutable:** revise `allowedTools`, `toolPolicies`, execution flag y chat allowlist.
- **Resultado rechazado:** revise schema de salida, content type y límites de caracteres.
- **Demo inaccesible:** mantenga host loopback, Origin/Host locales y bearer token activo.
