# Seguridad y limitaciones

## Controles implementados

- Configuración MCP local, acotada y con tokens referenciados por nombre de variable.
- HTTPS obligatorio para LLM/MCP remotos; loopback explícito para desarrollo.
- Allowlist de servidores y herramientas.
- Registro inmutable con copias defensivas.
- Validación de schemas, argumentos, metadata y resultados; rechazo de claves peligrosas y referencias externas.
- Authorized chat IDs para ejecución.
- Límites de llamadas, rounds, timeout, duración, concurrencia, tamaño y discovery.
- Logs MCP sanitizados: no registran argumentos crudos, prompts, resultados ni credenciales.
- Demo con bearer authentication, comparación constant-time cuando corresponde, límites de request y guards Host/Origin de loopback.

## Amenazas y límites

Los mensajes de WhatsApp, documentos, propuestas LLM, metadata y resultados MCP son entradas no confiables. Las políticas textuales de grounding reducen comportamiento indeseado, pero no son una frontera de seguridad absoluta contra prompt injection.

La tool poisoning puede ocurrir si un servidor remoto publica descripciones o schemas maliciosos. El registry limita forma y tamaño, y la policy limita autorización, pero no puede demostrar la intención del servidor. `read-only` es declarativo. La cancelación local aborta la solicitud del cliente; no prueba que el remoto haya detenido su procesamiento.

Los endpoints heredados `/send` y `/qr` no tienen autenticación. La aplicación no implementa OAuth, roles, rate limiting HTTP, memoria de conversación persistente ni un ledger durable de auditoría.

## Credenciales y datos

API keys, bearer tokens, sesiones `.wwebjs_auth`, `.wwebjs_cache`, `.env`, `config/mcp.json` y documentos operativos no se versionan. El contenido de knowledge y mensajes elegibles puede transmitirse al proveedor LLM configurado. No se debe activar la función con datos sensibles sin controles externos adecuados.

## Dependencias y release

La última auditoría validada registró 35 vulnerabilidades en la raíz, 19 de producción (5 moderadas, 13 altas y 1 crítica), y 0 vulnerabilidades de producción en el demo. Los conteos no son permanentes; deben volver a ejecutarse en cada release. La auditoría demo de la preparación final tuvo además un fallo temporal DNS al consultar el endpoint de advisories (`ENOTFOUND registry.npmjs.org`).

v1.2.0 es un lanzamiento de desarrollo. WhatsApp en vivo, Groq/LLM externo y MCP externo: **NOT EXECUTED**. Producción: **NOT APPROVED**.
