# Configuración

La aplicación lee variables desde `process.env`; `npm run start` usa `node --env-file-if-exists=.env index`. Los valores reales nunca deben publicarse. Las rutas de configuración MCP y los documentos de conocimiento operativos están ignorados por Git.

## Activación efectiva

```text
AI_AUTO_REPLY_ENABLED
├─ AI_KNOWLEDGE_ENABLED -> Knowledge Base
│  └─ AI_KNOWLEDGE_HOT_RELOAD -> polling hot reload
└─ AI_MCP_ENABLED -> MCP connections + discovery
   └─ AI_MCP_EXECUTION_ENABLED + authorized chats + read-only policies -> tool execution
```

Cuando AI está desactivada, Knowledge Base, MCP y auto-reply quedan efectivamente desactivados aunque sus flags individuales estén en `true`. MCP discovery puede estar activo sin ejecutar herramientas. El código exige un modelo LLM cuando AI está activa; los proveedores remotos requieren HTTPS y API key.

## Aplicación raíz

### IA y proveedor LLM

| Variable | Default | Valores/condición | Seguridad |
| --- | --- | --- | --- |
| `AI_AUTO_REPLY_ENABLED` | `false` | `true`/`false`; flag raíz | Activa envío automático; comenzar con allowlist |
| `LLM_PROVIDER` | `openai-compatible` | Actualmente solo `openai-compatible` | No usar proveedores no implementados |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | URL `http`/`https`; remoto solo HTTPS; localhost puede usar HTTP | Sin userinfo, query ni fragment |
| `LLM_API_KEY` | vacío | Requerida si AI activa y URL no local | Secreto; no imprimir ni versionar |
| `LLM_MODEL` | vacío | Obligatorio cuando AI está activa | Debe existir en el proveedor elegido |
| `LLM_TIMEOUT_MS` | `15000` | entero `1..120000` | Acota espera de red |
| `LLM_MAX_OUTPUT_TOKENS` | `500` | entero `1..8192` | Limita salida |
| `LLM_TEMPERATURE` | `0.3` | número `0..2` | Controla variabilidad |
| `AI_SYSTEM_PROMPT` | prompt general en inglés | texto; máximo 20.000 caracteres | No incluir secretos |
| `AI_AUTO_REPLY_MAX_CONCURRENT` | `3` | entero `1..100` | Limita trabajo simultáneo |
| `AI_AUTO_REPLY_CHAT_COOLDOWN_MS` | `5000` | entero `0..86400000` | Evita respuestas repetitivas |
| `AI_AUTO_REPLY_DEDUP_TTL_MS` | `600000` | entero `1000..86400000` | Retención de IDs en memoria |
| `AI_AUTO_REPLY_DEDUP_MAX_ENTRIES` | `10000` | entero `1..100000` | Límite de memoria |
| `AI_AUTO_REPLY_MAX_RESPONSE_CHARS` | `2000` | entero `1..20000` | Rechaza respuestas demasiado grandes |
| `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` | lista vacía | IDs separados por coma, sin whitespace interno | Recomendada para pruebas; allowlist vacía permite chats elegibles |
| `AI_CONTEXT_MAX_TOTAL_CHARS` | `40000` | entero `1..100000` | Límite de contexto compuesto |

### Knowledge Base

| Variable | Default | Valores/condición |
| --- | --- | --- |
| `AI_KNOWLEDGE_ENABLED` | `false` | booleano; efectiva solo con AI activa |
| `AI_KNOWLEDGE_DIRECTORY` | `./knowledge` | ruta resuelta bajo la aplicación; directorio real |
| `AI_KNOWLEDGE_MAX_FILES` | `20` | entero `1..100` |
| `AI_KNOWLEDGE_MAX_FILE_CHARS` | `10000` | entero `1..100000` |
| `AI_KNOWLEDGE_MAX_TOTAL_CHARS` | `20000` | entero `1..1000000`, >= max file chars |
| `AI_KNOWLEDGE_HOT_RELOAD` | `false` | booleano; efectiva si AI y Knowledge están activas |
| `AI_KNOWLEDGE_RELOAD_INTERVAL_MS` | `5000` | entero `1000..600000` |

### MCP

| Variable | Default | Valores/condición |
| --- | --- | --- |
| `AI_MCP_ENABLED` | `false` | booleano; activa conexiones y discovery solo con AI |
| `AI_MCP_CONFIG_FILE` | `./config/mcp.json` | ruta relativa dentro de la aplicación |
| `AI_MCP_CONNECTION_TIMEOUT_MS` | `10000` | entero `1000..120000` |
| `AI_MCP_MAX_SERVERS` | `5` | entero `1..20` |
| `AI_MCP_DISCOVERY_TIMEOUT_MS` | `10000` | entero `1000..120000` |
| `AI_MCP_MAX_TOOLS_PER_SERVER` | `50` | entero `1..1000` |
| `AI_MCP_MAX_DISCOVERY_PAGES` | `10` | entero `1..100` |
| `AI_MCP_MAX_TOOL_CALLS` | `3` | entero `1..10` |
| `AI_MCP_EXECUTION_ENABLED` | `false` | booleano; requiere AI + MCP + policies + chats autorizados |
| `AI_MCP_TOOL_TIMEOUT_MS` | `10000` | entero `1000..120000` |
| `AI_MCP_MAX_TOOL_ROUNDS` | `1` | entero `1..3`; la implementación opera una continuación |
| `AI_MCP_MAX_TOOL_RESULT_CHARS` | `12000` | entero `100..100000` |
| `AI_MCP_MAX_TOTAL_TOOL_RESULT_CHARS` | `24000` | entero `100..200000` |
| `AI_MCP_MAX_EXECUTION_DURATION_MS` | `30000` | entero `1000..300000` |
| `AI_MCP_MAX_CONCURRENT_TOOL_EXECUTIONS` | `3` | entero `1..20` |

Los nombres de variables de tokens MCP no están fijados por la aplicación: cada servidor declara un `auth.tokenEnv` en `config/mcp.json`, por ejemplo `MCP_INVENTORY_TOKEN`. El valor se obtiene del entorno y nunca debe escribirse en el JSON.

## Demo MCP

Estas variables solo pertenecen a `examples/mcp-demo-server`:

| Variable | Default | Valores/condición |
| --- | --- | --- |
| `MCP_DEMO_HOST` | `127.0.0.1` | Solo `127.0.0.1`, `localhost` o `::1` |
| `MCP_DEMO_PORT` | `3100` | entero `1..65535` |
| `MCP_DEMO_PATH` | `/mcp` | ruta acotada sin `//` |
| `MCP_DEMO_AUTH_ENABLED` | `true` | booleano; false solo en entorno local aislado |
| `MCP_DEMO_TOKEN` | vacío | obligatorio si auth está activa; secreto local |

El puerto HTTP raíz no es configurable: `index.js` usa `3000`.
