# Base de conocimiento local

Esta carpeta permite cargar información local para una futura fase de respuestas con contexto. En Phase 3.1 la base se valida y queda disponible en memoria, pero todavía no se inyecta en las solicitudes al LLM.

## Cómo habilitarla

La base solo se activa cuando ambas variables están en `true`:

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_KNOWLEDGE_ENABLED=true
AI_KNOWLEDGE_DIRECTORY=./knowledge
AI_KNOWLEDGE_HOT_RELOAD=false
AI_KNOWLEDGE_RELOAD_INTERVAL_MS=5000
```

Después de cambiar la configuración, reinicia la aplicación. La recarga de archivos es opcional y no utiliza file watchers.

Para activar la recarga automática de documentos, configura también `AI_KNOWLEDGE_HOT_RELOAD=true`. La comprobación usa un intervalo controlado y requiere que las tres funcionalidades (`AI_AUTO_REPLY_ENABLED`, `AI_KNOWLEDGE_ENABLED` y `AI_KNOWLEDGE_HOT_RELOAD`) estén habilitadas. Los cambios válidos se publican después de ser detectados y validados; no se garantiza una latencia exacta.

## Archivos compatibles

Se admiten archivos `.md`, `.txt`, `.json` y `.csv`. El contenido se lee como UTF-8, se normalizan los saltos de línea y los documentos JSON deben tener sintaxis válida. No se recorren subdirectorios.

Los límites por defecto son 20 archivos, 10.000 caracteres por archivo y 20.000 caracteres totales. Se pueden ajustar mediante `AI_KNOWLEDGE_MAX_FILES`, `AI_KNOWLEDGE_MAX_FILE_CHARS` y `AI_KNOWLEDGE_MAX_TOTAL_CHARS`, respetando los límites máximos de configuración.

## Agregar documentos

Coloca documentos de negocio directamente en esta carpeta y reinicia la aplicación. `README.md` y los archivos cuyo nombre contiene `.example.` se excluyen automáticamente. El archivo `example-business.example.md` es un ejemplo ficticio y no se carga; para activarlo intencionalmente, copia su contenido a un archivo con nombre operativo, por ejemplo `company.md`.

Los documentos operativos están excluidos por Git para evitar commits accidentales. Solo este README y el ejemplo ficticio están versionados.

No incluyas API keys, credenciales, sesiones, datos personales, conversaciones reales ni información confidencial. Cuando las respuestas automáticas y la base de conocimiento están habilitadas, el contenido elegible se transmite al proveedor LLM configurado.
