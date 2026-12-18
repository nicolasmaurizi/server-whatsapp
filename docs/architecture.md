# Arquitectura del sistema

## Alcance

La aplicación es un proceso Node.js CommonJS que arranca Express y un cliente `whatsapp-web.js`. `server.js` carga configuración, crea `KnowledgeService` y `MCPManager`, registra el handler de mensajes entrantes y, si la IA está habilitada, crea el proveedor LLM y `AutoReplyService`. `index.js` escucha en el puerto 3000 y coordina el apagado.

## Componentes

| Componente | Responsabilidad | Estado |
| --- | --- | --- |
| Express | `/send` y `/qr` | Implementado; endpoints sin autenticación |
| WhatsApp Web | QR, sesión `LocalAuth`, eventos entrantes y envío | Implementado; integración no oficial |
| AutoReplyService | Elegibilidad, límites, contexto, LLM y respuesta | Implementado |
| ContextBuilder | System prompt, conocimiento y mensaje de usuario | Implementado |
| KnowledgeService | Carga, snapshot, metadata y hot reload | Opcional, implementado |
| LLM provider | API OpenAI-compatible y normalización | Opcional, implementado |
| MCPManager | Configuración, conexiones y lifecycle | Opcional, implementado |
| Tool registry | Snapshot inmutable de herramientas descubiertas | Opcional, implementado |
| Execution policy | Chat autorizado, allowlist y política read-only | Opcional, implementado |
| Demo Noventia | Servidor MCP local independiente | Opcional, implementado |

## Flujo de arranque

1. Se cargan configuraciones desde `process.env`.
2. Se inicializa la Knowledge Base si AI y Knowledge Base están habilitadas.
3. Se inicializa MCP si AI y MCP discovery están habilitados.
4. Se crea el servicio LLM/Auto Reply si AI está habilitada.
5. Se inicializa el cliente WhatsApp y se expone el QR cuando corresponde.

La ejecución de herramientas requiere además la flag de ejecución, políticas explícitas y una allowlist de chats. MCP no habilita mutaciones por sí mismo.

## Diagramas

- [Arquitectura general](diagrams/system-architecture.md)
- [Secuencia de mensajes](diagrams/message-processing.md)
- [Arquitectura MCP](diagrams/mcp-architecture.md)
- [Lifecycle Knowledge Base](diagrams/knowledge-lifecycle.md)
- [Fronteras de seguridad](diagrams/security-boundaries.md)

## Decisiones y límites

El sistema conserva un snapshot en memoria para desacoplar el procesamiento del estado mutable de archivos. El MCP registry entrega copias defensivas. La continuación LLM está limitada a una ronda. No hay base de datos, memoria de conversación persistente, OAuth ni transporte MCP adicional implementado.
