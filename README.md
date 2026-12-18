# server-whatsapp

Integración no oficial de WhatsApp Web para Node.js con respuestas automáticas opcionales mediante un proveedor LLM compatible con Chat Completions, una base de conocimiento local y herramientas MCP autorizadas.

## Estado del proyecto

Versión actual: **1.2.0** · lanzamiento de desarrollo · **producción: NOT APPROVED**.

La validación local de MCP, el servidor Noventia y el flujo end-to-end simulado están aprobados. No se ejecutaron pruebas en vivo con WhatsApp, Groq/otro LLM externo ni servidores MCP externos.

## Capacidades principales

- WhatsApp Web mediante `whatsapp-web.js` y `LocalAuth`.
- Endpoints heredados `POST /send` y `GET /qr`.
- Respuestas automáticas opcionales para mensajes privados de texto.
- Proveedor LLM OpenAI-compatible configurable.
- Deduplicación, cooldown, límites de concurrencia y allowlist de chats.
- Base de conocimiento local con `.md`, `.txt`, `.json` y `.csv`, snapshots inmutables y hot reload por polling.
- Cliente MCP opcional para múltiples servidores Streamable HTTP.
- Descubrimiento, allowlists, registro inmutable, tool calling, políticas `read-only`, validación Ajv, budgets, normalización y continuación LLM.
- Servidor MCP local independiente con datos ficticios de Empresa Noventia.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario WhatsApp] --> W[WhatsApp Web<br/>whatsapp-web.js]
    W --> A[AutoReplyService]
    A --> D[Eligibility<br/>dedup/cooldown/allowlist]
    A --> C[ContextBuilder]
    K[(Knowledge directory<br/>local documents)] --> KS[KnowledgeService<br/>validated immutable snapshot]
    KS --> C
    C --> L[LLM provider<br/>OpenAI-compatible]
    L --> A
    A -. optional tools .-> TA[LLM tool adapter]
    TA --> P[Execution policy]
    P --> V[Ajv argument validation]
    V --> B[Execution budget]
    B --> X[MCP tool executor]
    X --> R[Result normalizer]
    R --> L
    X --> M[MCPManager]
    M --> G[Immutable tool registry]
    M --> E1[External MCP server 1]
    M --> E2[External MCP server 2]
    N[Noventia demo server<br/>optional local fixture] -. Streamable HTTP .-> M
```

Las cajas azules representan componentes implementados; los servidores MCP externos son integraciones opcionales fuera del repositorio. La declaración `read-only` es una política local y no demuestra que un servidor remoto sea inmutable.

## Stack

- Node.js `>=26.13.1 <27`, npm `>=11.20.0 <12`.
- Express 5, `whatsapp-web.js`, Puppeteer/Chromium mediante la integración WhatsApp.
- Cliente MCP oficial `2.6.0` y Ajv `8.20.0`.
- Jest 30 y Supertest para pruebas.
- Servidor demo aislado con `@modelcontextprotocol/server` `2.6.0`, `@modelcontextprotocol/node` `2.1.3` y Zod `4.6.7`.

## Inicio rápido

```powershell
Copy-Item .env.example .env
npm ci
npm run start
```

Abrir `http://localhost:3000/qr` para vincular WhatsApp. La sesión local se guarda en `.wwebjs_auth/`; no se debe versionar ni eliminar si se desea reutilizarla.

La IA está desactivada por defecto. Para activarla se requieren `AI_AUTO_REPLY_ENABLED=true`, un modelo, un proveedor compatible y una clave para proveedores remotos. Consulte [configuración](docs/configuration.md) y [proveedores LLM](docs/llm-providers.md).

## Knowledge Base y MCP

La configuración de la base de conocimiento está en [Knowledge Base](docs/knowledge-base.md). Los documentos operativos de `knowledge/` son privados y están excluidos de Git.

MCP se activa por separado para descubrimiento y ejecución. La configuración activa vive en `config/mcp.json`, ignorada por Git, y debe basarse en `config/mcp.example.json`. Consulte la [guía MCP](docs/mcp-integration.md).

## Servidor Noventia

El servidor de demostración es independiente:

```powershell
cd examples/mcp-demo-server
npm ci
Copy-Item .env.example .env
# Definir MCP_DEMO_TOKEN sin publicarlo
npm start
```

Por defecto escucha en `127.0.0.1:3100/mcp`, exige bearer authentication y ofrece cinco herramientas de consulta sobre datos ficticios. Consulte su [README](examples/mcp-demo-server/README.md).

## Pruebas

```powershell
npm test
cd examples/mcp-demo-server
npm test
```

La suite local no inicia una sesión real de WhatsApp ni contacta proveedores externos. El procedimiento completo está en [testing](docs/testing.md).

## Seguridad y limitaciones

- WhatsApp Web es una integración no oficial y depende de cambios externos.
- `/send` y `/qr` son endpoints heredados sin autenticación; no exponga el servidor públicamente sin una frontera autenticada.
- Mensajes, prompts y contexto habilitado se envían al proveedor LLM configurado.
- Mensajes, documentos, propuestas LLM y resultados MCP son entradas no confiables; las instrucciones incrustadas no son una frontera de seguridad garantizada.
- Las declaraciones remotas `read-only` y las annotations no garantizan que la herramienta remota no mute datos.
- La cancelación local no prueba que el servidor remoto haya dejado de procesar.
- La auditoría raíz más reciente registró 35 vulnerabilidades totales y 19 de producción (5 moderadas, 13 altas y 1 crítica); estos conteos pueden cambiar y no se resolvieron con upgrades forzados.
- La producción está **NOT APPROVED**.

Consulte [security](docs/security.md) para los límites completos.

## Documentación

- [Arquitectura](docs/architecture.md)
- [Configuración](docs/configuration.md)
- [Knowledge Base](docs/knowledge-base.md)
- [Proveedores LLM](docs/llm-providers.md)
- [Integración MCP](docs/mcp-integration.md)
- [Seguridad y limitaciones](docs/security.md)
- [Testing](docs/testing.md)
- [Release notes v1.2.0](docs/releases/v1.2.0.md)
- [Auditoría Phase 0](docs/audits/phase-0-legacy-whatsapp-audit.md)
- [Modernización](docs/modernization-roadmap.md)
- [Historial Phase 1–4](docs/phases/)

## Historial de releases

- `v1.2.0`: integración MCP opcional, servidor Noventia local y documentación consolidada.
- `v1.1.0`: base de conocimiento local, hot reload y modernización previa.
- `v1.0.0`: integración WhatsApp Web y respuestas automáticas iniciales.

No se incluyen badges, certificaciones ni afirmaciones de disponibilidad de producción.
