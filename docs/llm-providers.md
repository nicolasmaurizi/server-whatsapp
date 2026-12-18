# Proveedores LLM

## Contrato implementado

La aplicación implementa `openai-compatible` mediante `OpenAICompatibleProvider`. Envía `messages`, límites de tokens, temperature y, cuando corresponde, `tools` con funciones. Normaliza respuestas de texto y tool calls estructurados; rechaza respuestas ambiguas, excesivas o inválidas.

La URL remota debe usar HTTPS. Solo URLs locales explícitas pueden usar HTTP, lo que permite un proveedor local de desarrollo. No existe una integración nativa separada para Groq, OpenAI u otro proveedor: se usa el contrato compatible y el endpoint/configuración elegidos por el operador.

## Configuración mínima

```dotenv
AI_AUTO_REPLY_ENABLED=true
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://provider.example/v1
LLM_API_KEY=REEMPLAZAR_LOCALMENTE
LLM_MODEL=model-id
```

No publique `LLM_API_KEY`. El modelo debe estar disponible en el proveedor real.

## Tool calling

Cuando MCP discovery está activo, el registro se transforma en funciones provider-safe. Si execution está desactivado, el LLM puede recibir herramientas descubiertas para inspección/advertisement, pero la aplicación no ejecuta propuestas. Con execution activo, solo se anuncian herramientas elegibles para el chat y políticas `read-only` explícitas.

El orquestador permite una ronda de tool calls y una continuación LLM. La respuesta final se valida como texto antes de enviarse a WhatsApp. Una segunda propuesta de herramientas se rechaza.

## Pruebas y límites

Las pruebas usan un proveedor simulado y loopback; no prueban credenciales, cuotas, latencia ni políticas del proveedor externo. La validación en vivo con Groq u otro LLM está **NOT EXECUTED** en v1.2.0.
