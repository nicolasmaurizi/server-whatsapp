# Phase 3.1 - Configurable Local Knowledge Base Foundation

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **PASS WITH LIMITATIONS**

## Objective

Phase 3.1 adds a provider-independent local knowledge foundation. Operators can configure a local directory containing Markdown, text, JSON, or CSV documents. The application validates and loads those documents once into an immutable in-memory snapshot.

This phase does not implement RAG, embeddings, semantic search, ranking, vector storage, conversation memory, hot reload, or knowledge injection into LLM requests. Those decisions remain for later phases.

## Architecture

- `src/config/knowledge.config.js` parses and validates knowledge settings independently from filesystem operations.
- `src/services/knowledge/knowledge.loader.js` performs bounded, nonrecursive native filesystem loading and content validation.
- `src/services/knowledge/knowledge.service.js` owns the initialization lifecycle and immutable snapshot metadata.
- `server.js` initializes knowledge before registering the optional AI message listener. The snapshot is not yet passed to the LLM service.

The effective knowledge flag is the conjunction of `AI_AUTO_REPLY_ENABLED` and `AI_KNOWLEDGE_ENABLED`. This prevents knowledge work when automatic replies are disabled.

## Configuration contract

```dotenv
AI_KNOWLEDGE_ENABLED=false
AI_KNOWLEDGE_DIRECTORY=./knowledge
AI_KNOWLEDGE_MAX_FILES=20
AI_KNOWLEDGE_MAX_FILE_CHARS=10000
AI_KNOWLEDGE_MAX_TOTAL_CHARS=20000
```

Relative directories resolve from the application root. Absolute directories are supported. The implementation enforces these hard bounds:

- Files: 1-100.
- Characters per file: 1-100,000.
- Total characters: 1-1,000,000.

When knowledge is inactive, the loader does not access the directory, read files, or allocate a snapshot. Existing installations therefore continue to work without a `knowledge` directory.

## Directory and document conventions

The repository includes `knowledge/README.md` and the fictional `knowledge/example-business.example.md`. The README is documentation only. Files containing `.example.` and `README.md` are excluded automatically, so the example cannot become active knowledge accidentally.

Operators can intentionally activate the example by copying it to an operational filename. Operator-specific documents are ignored by Git through the `knowledge/*` policy; only the safe README and example are versioned.

Supported files are `.md`, `.txt`, `.json`, and `.csv`. Files are read as UTF-8, BOMs are removed, line endings are normalized, and JSON syntax is validated. CSV is treated as plain text. Hidden files/directories, symbolic links, non-regular files, unsupported extensions, and nested directories are ignored. Empty documents are ignored; an enabled directory with no non-empty eligible documents fails initialization.

Each normalized document has this shape:

```javascript
{
  id: 'company',
  filename: 'company.md',
  extension: '.md',
  content: '...',
  characterCount: 1200
}
```

Documents are sorted by filename and receive stable unique IDs when filename stems repeat. Absolute paths are not exposed to consumers.

## Initialization and failure policy

Knowledge initialization runs during application startup before AI automatic-reply listener registration. A successful load emits only sanitized counts:

```text
Local knowledge base enabled
Knowledge documents loaded: 3
Knowledge characters loaded: 4500
```

When inactive, startup logs `Local knowledge base disabled`. Missing directories, inaccessible paths, invalid UTF-8, invalid JSON, excessive files, oversized documents, and excessive aggregate content produce explicit sanitized initialization errors. The application does not continue with an incomplete snapshot or start AI replies with invalid knowledge configuration. The existing initialization failure containment preserves the server's controlled failure status and cleanup behavior.

## Security and privacy

- Reads are limited to the configured directory and its immediate files.
- Resolved paths are checked for containment.
- Symbolic links and non-regular files are not loaded.
- Reads are bounded before allocating content buffers and rechecked through file metadata.
- File contents remain data; they are never evaluated, executed, or interpreted as configuration.
- No document content, absolute path, credential, WhatsApp message, or authentication artifact is logged.
- Knowledge is kept in memory only for the process lifetime.
- Do not place secrets, personal information, customer messages, or confidential material in local knowledge documents. Future phases that inject knowledge into prompts will transmit enabled content to the configured LLM provider.

## Automated validation

Focused tests cover configuration defaults and strict validation, effective feature activation, supported formats, Unicode and BOM handling, line-ending normalization, JSON and UTF-8 failures, hidden/example/unsupported/nested entries, deterministic ordering, duplicate stems, symlink handling where supported, empty directories, and file/count/aggregate limits. Knowledge service tests cover disabled no-op initialization, one-time loading, metadata, and frozen snapshots.

The existing WhatsApp, LLM, and automatic-reply tests remain part of the full suite. No real WhatsApp connection, LLM request, QR scan, or message send was performed.

## Known limitations and Phase 3.2 requirements

- Knowledge is loaded only at startup; there is no hot reload or file watcher.
- The snapshot is not injected into LLM requests yet.
- There is no retrieval, ranking, conversation memory, database, vector store, or external knowledge service.
- An enabled knowledge base requires at least one valid non-empty operational document.
- Phase 3.2 must define the direct context-injection format, prompt boundaries, total prompt budget, privacy treatment, and tests proving knowledge is included only when both feature flags and initialization are valid.
