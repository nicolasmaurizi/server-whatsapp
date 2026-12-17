
## 🚀 Proyecto rápido: Enviar y recibir mensajes de WhatsApp desde Node.js 

Estos días estuve probando whatsapp-web.js integrado con Express para crear una API sencilla que permite:

✅ Mostrar el código QR de conexión en el navegador.
✅ Enviar mensajes de WhatsApp vía POST desde cualquier cliente.
✅ Responder mensajes de forma programática.

🔍 ¿Por qué hacerlo?

Integración con sistemas internos.

Automatización de notificaciones a clientes.

Respuesta automática a ciertos comandos.

📄 Documentación básica del proyecto

Endpoint para ver QR: GET /qr

Endpoint para enviar mensaje:

POST /send
{
  "number": "Country code + area code + phone number",
  "message": "Hola desde Node.js 🚀"
}

Cliente autenticado con LocalAuth para no tener que escanear cada vez.

⚠️ Nota importante: No usar para spam masivo, WhatsApp puede bloquear cuentas por automatización abusiva.

## ¿Como comenzar?

- git clone (copia este repositorio a tu PC)
- Instalar Node.js 26.13.1 LTS y npm 11.20.0
- npm ci (instalacion reproducible desde package-lock.json)
- npm run start (Ejecuta este proyecto)

El proyecto requiere Node.js >=26.13.1 <27 y npm >=11.20.0 <12.

## Configuracion AI opcional

La capa LLM es independiente de WhatsApp y esta desactivada por defecto. Copiar `.env.example` a `.env` solo para desarrollo local y configurar las variables requeridas si se desea validar el servicio:

```dotenv
AI_AUTO_REPLY_ENABLED=false
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=
LLM_MODEL=
LLM_TIMEOUT_MS=15000
LLM_MAX_OUTPUT_TOKENS=500
LLM_TEMPERATURE=0.3
AI_SYSTEM_PROMPT="Respond helpfully and concisely in the user's language."
AI_AUTO_REPLY_MAX_CONCURRENT=3
AI_AUTO_REPLY_CHAT_COOLDOWN_MS=5000
AI_AUTO_REPLY_DEDUP_TTL_MS=600000
AI_AUTO_REPLY_DEDUP_MAX_ENTRIES=10000
AI_AUTO_REPLY_MAX_RESPONSE_CHARS=2000
AI_AUTO_REPLY_ALLOWED_CHAT_IDS=
```

La activacion valida estrictamente el proveedor, URL, modelo, credenciales y limites. Con `AI_AUTO_REPLY_ENABLED=true`, se procesan solo mensajes entrantes privados de texto y se responde al chat original, respetando deduplicacion, cooldown, allowlist y limites de concurrencia. Las pruebas usan WhatsApp y `fetch` simulados; no generan llamadas externas ni mensajes reales.

💬 Creo que este tipo de integraciones pueden ser un gran paso para soluciones de atención al cliente, seguimiento de pedidos y bots de soporte.
