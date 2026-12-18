# Testing y validación

## Suites

Desde la raíz:

```powershell
npm ci
npm ls --all
npm test
npm audit
npm audit --omit=dev
git diff --check
```

Para el demo:

```powershell
cd examples/mcp-demo-server
npm ci
npm ls --all
npm test
npm audit
npm audit --omit=dev
```

Las suites root cubren configuración, Knowledge Base, contexto, LLM, auto-reply, MCP client/discovery/registry/execution y el flujo cruzado con el demo. La suite demo cubre configuración, bearer auth, Host/Origin, tamaño de request, schemas, las cinco tools y shutdown.

## Última validación documentada

- Root: 31 suites y 129 tests aprobados.
- Demo: 1 suite y 7 tests aprobados.
- Syntax checks JavaScript: 63 archivos aprobados.
- MCP protocol loopback con SDK oficial: PASS.
- E2E local simulado con Noventia, LLM simulado y WhatsApp simulado: PASS.
- `npm ci`, `npm ls --all` y `git diff --check`: PASS.

Los avisos del SDK sobre `responseMode: 'json'` del demo son esperados por la configuración de demostración. Un audit demo posterior no pudo alcanzar temporalmente `registry.npmjs.org` por DNS; no debe interpretarse como una auditoría limpia nueva.

## Qué no valida esta suite

No se inicia WhatsApp real, no se escanea QR, no se envían mensajes reales, no se contacta Groq/otro LLM externo y no se usa un MCP externo. Tampoco se certifica que un servidor remoto respete una política read-only o que detenga trabajo tras una cancelación.
