# 🚀 WhatsApp desde Node.js con respuestas automáticas mediante IA

Estos días estuve probando `whatsapp-web.js` integrado con Express para crear una API sencilla que permite enviar y recibir mensajes de WhatsApp desde Node.js. De forma opcional, la aplicación puede usar un LLM compatible con Chat Completions para generar respuestas automáticas a mensajes entrantes.

No es una integración con la API oficial de WhatsApp: utiliza WhatsApp Web mediante `whatsapp-web.js`.

## ✅ Funcionalidades

- Autenticación de WhatsApp mediante código QR en el navegador.
- Envío de mensajes mediante un endpoint HTTP `POST`.
- Recepción de mensajes entrantes.
- Respuestas automáticas opcionales generadas por un LLM.
- Proveedor y modelo LLM configurables.
- Comportamiento del asistente personalizable mediante un system prompt.
- Respuestas enviadas exclusivamente al chat privado de origen.
- Deduplicación de mensajes, cooldown por chat y límite de concurrencia.
- Allowlist opcional de chats para pruebas controladas.
- Autenticación persistente mediante `LocalAuth`, para no escanear el QR en cada inicio.

La funcionalidad de IA está desactivada por defecto.

## 🔍 ¿Por qué hacerlo?

Este tipo de integración puede servir como punto de partida para:

- Integración con sistemas internos.
- Automatización de notificaciones a clientes.
- Atención al cliente mediante inteligencia artificial.
- Asistentes comerciales.
- Bots de soporte.
- Respuestas automáticas a consultas frecuentes.
- Prototipos de asistentes conversacionales para WhatsApp.

Estos son posibles casos de uso; el proyecto incluye una base de conocimiento local opcional y una integración MCP opcional para consultar herramientas remotas autorizadas.

## 🔄 ¿Cómo funciona?

### Modo tradicional

Con `AI_AUTO_REPLY_ENABLED=false`, la aplicación funciona como una integración tradicional de WhatsApp: permite autenticarse, recibir eventos y enviar mensajes mediante sus endpoints, sin invocar un LLM.

### Modo con inteligencia artificial

Con `AI_AUTO_REPLY_ENABLED=true`:

1. WhatsApp recibe un mensaje privado de texto.
2. La aplicación valida que el mensaje sea elegible y que respete los límites configurados.
3. El mensaje y el system prompt configurado se envían al LLM.
4. El LLM genera una respuesta.
5. La aplicación valida el texto generado.
6. La respuesta se envía al chat de WhatsApp que originó el mensaje.

```mermaid
flowchart LR
    W[Mensaje privado de texto] --> V{¿Es elegible?}
    V -- No --> I[Ignorar]
    V -- Sí --> L[Consultar LLM]
    L --> R{¿Respuesta válida?}
    R -- No --> I
    R -- Sí --> S[Responder al chat de origen]
```

## 📄 Endpoints

### Ver el QR

```http
GET /qr
```

Abre esta URL en el navegador para consultar la representación HTML del QR cuando haya uno disponible.

### Enviar un mensaje

```http
POST /send
Content-Type: application/json
```

```json
{
  "number": "Country code + area code + phone number",
  "message": "Hola desde Node.js 🚀"
}
```

El número puede incluir el sufijo `@c.us`; si no lo incluye, la aplicación lo agrega. El endpoint requiere los campos `number` y `message`.

## 🛠️ ¿Cómo comenzar?

Requisitos:

- Node.js `>=26.13.1 <27`.
- npm `>=11.20.0 <12`.

Clonar el repositorio e instalar las dependencias:

```bash
git clone https://github.com/nicolasmaurizi/server-whatsapp.git
cd server-whatsapp
npm ci
```

La dependencia `whatsapp-web.js` está fijada al commit oficial de compatibilidad [38eb45b](https://github.com/wwebjs/whatsapp-web.js/commit/38eb45b2759450cc6fccb6a7a3f2cbc3bdb87db2). WhatsApp Web puede cambiar y afectar la compatibilidad.

Para configurar la IA de forma opcional:

```bash
Copy-Item .env.example .env
```

En Linux/macOS:

```bash
cp .env.example .env
```

Iniciar la aplicación:

```bash
npm run start
```

Abrir `http://localhost:3000/qr` en el navegador y vincular la cuenta escaneando el QR desde WhatsApp. `LocalAuth` mantiene la autenticación local para reutilizarla en inicios posteriores. No elimines `.wwebjs_auth/` si quieres conservar esa sesión.

## ⚙️ Configuración de IA opcional

La capa LLM es independiente de WhatsApp y las respuestas automáticas están desactivadas por defecto. El proveedor debe exponer una API compatible con Chat Completions. Los cambios de configuración requieren reiniciar la aplicación.

La base de conocimiento local valida y carga documentos al iniciar la aplicación. Con ambas variables siguientes habilitadas, esos documentos se incluyen como contexto de referencia en las respuestas automáticas:

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_KNOWLEDGE_ENABLED=true
AI_KNOWLEDGE_DIRECTORY=./knowledge
AI_KNOWLEDGE_HOT_RELOAD=true
AI_KNOWLEDGE_RELOAD_INTERVAL_MS=5000
```

La base MCP opcional está desactivada por defecto. Requiere `AI_AUTO_REPLY_ENABLED=true` y `AI_MCP_ENABLED=true`, además de un `config/mcp.json` local basado en `config/mcp.example.json`. Puede configurar múltiples servidores mediante transporte Streamable HTTP; la aplicación descubre herramientas autorizadas y las adapta al proveedor LLM.

La ejecución MCP requiere además `AI_MCP_EXECUTION_ENABLED=true`, una política `read-only` explícita por herramienta y una allowlist no vacía de chats autorizados. Las propuestas pasan por validación y límites de ejecución antes de continuar con el LLM; nunca se envían propuestas ni resultados intermedios a WhatsApp.

Para pruebas locales existe un servidor MCP independiente y opcional en [`examples/mcp-demo-server`](examples/mcp-demo-server/), con datos ficticios de Empresa Noventia. Consulta su README y `config/mcp.noventia.example.json`; no requiere conexión externa ni modifica la configuración real del operador.

Agrega documentos `.md`, `.txt`, `.json` o `.csv` directamente en `./knowledge`. Con hot reload habilitado, los cambios válidos se detectan y se publican automáticamente después de la validación; no se garantiza una latencia exacta de cinco segundos. Los cambios de variables de entorno todavía requieren reiniciar la aplicación. El contenido habilitado se transmite al proveedor LLM configurado; no incluyas secretos ni información confidencial.

```dotenv
# Funcionalidad de IA (desactivada por defecto)
AI_AUTO_REPLY_ENABLED=false

# Proveedor LLM compatible con Chat Completions
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=
LLM_MODEL=
LLM_TIMEOUT_MS=15000
LLM_MAX_OUTPUT_TOKENS=500
LLM_TEMPERATURE=0.3
AI_CONTEXT_MAX_TOTAL_CHARS=40000

# Comportamiento del asistente
AI_SYSTEM_PROMPT="Respond helpfully and concisely in the user's language."

# Límites de procesamiento
AI_AUTO_REPLY_MAX_CONCURRENT=3
AI_AUTO_REPLY_CHAT_COOLDOWN_MS=5000
AI_AUTO_REPLY_DEDUP_TTL_MS=600000
AI_AUTO_REPLY_DEDUP_MAX_ENTRIES=10000
AI_AUTO_REPLY_MAX_RESPONSE_CHARS=2000

# Allowlist opcional para pruebas controladas
AI_AUTO_REPLY_ALLOWED_CHAT_IDS=
```

Cuando la IA está habilitada, `LLM_BASE_URL`, `LLM_API_KEY` y `LLM_MODEL` deben ser compatibles con el proveedor elegido. Para endpoints remotos se requiere HTTPS y una clave válida. La allowlist acepta identificadores exactos de chats privados separados por comas; se recomienda configurarla antes de activar respuestas automáticas.

### Ejemplo de configuración con Groq

```dotenv
AI_AUTO_REPLY_ENABLED=true

LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=YOUR_GROQ_API_KEY
LLM_MODEL=openai/gpt-oss-20b

LLM_TIMEOUT_MS=15000
LLM_MAX_OUTPUT_TOKENS=500
LLM_TEMPERATURE=0.3

AI_SYSTEM_PROMPT="Respond helpfully and concisely in the user's language."
```

El modelo debe estar disponible en la cuenta de Groq utilizada. Consulta la [documentación oficial de Groq](https://console.groq.com/docs) y administra las claves desde [Groq API Keys](https://console.groq.com/keys). La disponibilidad y las condiciones de uso de los modelos pueden cambiar; no se asume que un modelo específico sea siempre gratuito.

Para una prueba controlada, configura también `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` con un único chat privado autorizado antes de habilitar las respuestas.

## ✍️ Personalización del asistente

El comportamiento del asistente se puede adaptar mediante la variable existente `AI_SYSTEM_PROMPT`, sin modificar el código de la aplicación.

Asistente general:

```dotenv
AI_SYSTEM_PROMPT="Respond helpfully and concisely in the user's language."
```

Atención al cliente:

```dotenv
AI_SYSTEM_PROMPT="Sos un asistente de atención al cliente. Respondé en español, de forma amable y clara. No inventes información."
```

Asistente comercial:

```dotenv
AI_SYSTEM_PROMPT="Sos un asistente comercial. Orientá al cliente, respondé consultas sobre productos y servicios y derivá a una persona cuando no tengas información suficiente."
```

El prompt se carga al iniciar la aplicación. No hay hot reload, archivos de prompts ni interfaz administrativa implementados.

## ⚠️ Seguridad, privacidad y limitaciones

- No usar para spam masivo: WhatsApp puede bloquear cuentas por automatización abusiva.
- Este proyecto utiliza una integración no oficial con WhatsApp Web.
- Los cambios de WhatsApp Web pueden afectar la compatibilidad; actualmente se utiliza un commit oficial fijado mientras se espera una versión estable con la corrección.
- Las API keys y las sesiones de autenticación deben permanecer privadas.
- El contenido de los mensajes privados elegibles se transmite al proveedor LLM configurado.
- Los endpoints HTTP existentes no tienen autenticación; no expongas la aplicación públicamente sin agregar una protección adecuada.
- Persisten limitaciones de seguridad conocidas en dependencias; revisa `npm audit` antes de cualquier despliegue.
- Las respuestas automáticas actualmente procesan únicamente mensajes privados de texto.
- No se implementó memoria de conversación: cada mensaje se procesa sin historial persistente.
- La deduplicación y los límites de procesamiento se mantienen en memoria y no coordinan múltiples procesos.
- El proyecto no debe considerarse listo para producción sin una revisión adicional de seguridad, privacidad, costos y operación.

## 🧪 Pruebas

Ejecutar la suite automatizada con:

```bash
npm test
```

Las pruebas usan WhatsApp simulado e interacciones HTTP del LLM simuladas; no envían mensajes reales ni realizan solicitudes a proveedores externos. Para conocer el diseño y las validaciones de cada fase, consulta:

- [Servicio LLM genérico](docs/phases/phase-2-1-2-generic-llm-service.md)
- [Respuestas automáticas de WhatsApp](docs/phases/phase-2-3-4-whatsapp-ai-auto-reply.md)
- [Validación funcional controlada](docs/phases/phase-2-5-controlled-functional-validation.md)
- [Hotfix de inicialización](docs/phases/phase-2-5-1-whatsapp-initialization-hotfix.md)
- [Corrección oficial de compatibilidad](docs/phases/phase-2-5-2-upstream-whatsapp-compatibility-fix.md)

La validación MCP local del lanzamiento v1.2.0 incluye interoperabilidad de protocolo con el SDK oficial, el servidor Noventia local y un flujo end-to-end simulado: **PASS**. No se ejecutaron pruebas en vivo con WhatsApp, Groq/otro LLM externo ni servidores MCP externos: **NOT EXECUTED**. El lanzamiento es de desarrollo y la producción está **NOT APPROVED**.

El informe de auditoría documenta las vulnerabilidades actuales de dependencias: la raíz registra 35 vulnerabilidades totales, incluidas 19 de producción (5 moderadas, 13 altas y 1 crítica). El servidor de demostración registra 0 vulnerabilidades de producción. Las vulnerabilidades de la raíz son principalmente transitivas de la cadena existente de WhatsApp/Puppeteer y no se resolvieron mediante actualizaciones forzadas.

💬 Creo que este tipo de integraciones pueden ser un gran paso para soluciones de atención al cliente, seguimiento de pedidos, bots de soporte y asistentes conversacionales configurables para WhatsApp.
