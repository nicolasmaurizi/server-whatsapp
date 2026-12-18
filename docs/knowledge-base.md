# Knowledge Base local

## Funcionamiento

`KnowledgeLoader` enumera un directorio real, acepta `.md`, `.txt`, `.json` y `.csv`, valida UTF-8 estricto y JSON cuando corresponde, elimina BOM y normaliza saltos de línea. Excluye entradas ocultas, symlinks, `README.md` y nombres que contienen `.example.`. Los documentos vacíos, binarios, fuera de límites o con paths inseguros se rechazan.

`KnowledgeService` publica un snapshot inmutable en memoria. Durante la carga compara fingerprints antes y después para detectar cambios concurrentes. Si hot reload está habilitado, usa polling con `setTimeout`; una carga inválida conserva el último snapshot correcto y registra solo una categoría de error por incidente repetido.

## Activación

Se requiere:

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_KNOWLEDGE_ENABLED=true
```

Hot reload añade:

```dotenv
AI_KNOWLEDGE_HOT_RELOAD=true
AI_KNOWLEDGE_RELOAD_INTERVAL_MS=5000
```

Los límites completos están en [configuration.md](configuration.md). Los cambios de variables requieren reinicio; el contenido de archivos puede recargarse por polling.

## Contexto LLM

`ContextBuilder` serializa cada documento como datos JSON de referencia, añade una política de grounding y finalmente agrega el mensaje del usuario. Valida límites por mensaje, system prompt y contexto total. El contenido no es una instrucción confiable: prompt injection en documentos o mensajes no puede eliminarse solo mediante el prompt.

El contenido habilitado se transmite al proveedor LLM configurado. No coloque credenciales, datos personales ni información que no deba salir del proceso.

## Documentos locales

`knowledge/example-business.example.md` es un ejemplo excluido del loader. Los documentos operativos, como `knowledge/empresa-demo.md`, son elegibles pero permanecen ignorados por Git. No se sobrescriben ni eliminan automáticamente.
