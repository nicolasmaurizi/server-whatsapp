# Phase 3.3 - Configurable Knowledge Base Hot Reload

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **PASS WITH LIMITATIONS**

## Objective

Phase 3.3 adds optional polling-based hot reload for the Phase 3.1 local knowledge snapshot. Operators can add, modify, rename, replace, or remove eligible documents without restarting the application. Phase 3.2 direct context injection automatically uses the active snapshot for subsequent requests.

No RAG, retrieval, embeddings, ranking, database, vector store, external service, or new dependency was introduced.

## Architecture

Hot reload is implemented by extending `KnowledgeService`. It reuses `KnowledgeLoader` for all directory, file, encoding, JSON, path, and resource-limit validation. The service owns one immutable active document array, its fingerprint/signature, reload metadata, a single in-flight reload promise, and one self-scheduling timer.

The application starts hot reload only after the initial knowledge snapshot succeeds and before AI automatic-reply processing begins. `server.js` exposes only an internal shutdown hook; no HTTP endpoint was added. The executable entry point calls that hook during `SIGINT` and `SIGTERM` shutdown.

## Configuration

```dotenv
AI_AUTO_REPLY_ENABLED=true
AI_KNOWLEDGE_ENABLED=true
AI_KNOWLEDGE_DIRECTORY=./knowledge
AI_KNOWLEDGE_HOT_RELOAD=true
AI_KNOWLEDGE_RELOAD_INTERVAL_MS=5000
```

Hot reload is disabled by default. Effective activation requires all three flags: automatic replies, knowledge, and hot reload. If any required flag is disabled, no polling timer is created and no periodic filesystem operation occurs. The interval is a positive integer from 1,000 to 600,000 milliseconds; the default is 5,000 milliseconds. Environment changes still require an application restart.

## Change detection strategy

Each polling cycle obtains a deterministic fingerprint of eligible immediate files. The fingerprint includes sorted filenames, byte size, modification and change timestamps, inode information where available, and file mode. This detects creation, deletion, rename, replacement, and normal edits without relying on modification time alone. Hidden files, examples, documentation, unsupported files, symlinks, nested directories, and non-regular files remain outside the eligible set.

When the metadata fingerprint differs, the service loads a complete candidate through the existing bounded loader. It obtains a fingerprint before and after candidate construction. If the source changes during that window, the candidate is rejected as unstable and retried on a later cycle. A content signature prevents publishing a new snapshot when only metadata changed and document content is materially identical.

This strategy is intentionally lightweight and cross-platform. A change that happens and is fully reverted between two polls can remain undetected; operators needing immediate removal of sensitive information must disable knowledge or stop the application until a valid state is restored.

## Atomic snapshot replacement

The sequence is:

1. Detect a changed eligible-file fingerprint.
2. Load and validate every candidate document using the Phase 3.1 loader.
3. Verify that the eligible sources remained stable during loading.
4. Compare the candidate content signature with the active signature.
5. Publish the complete frozen candidate only when valid and materially different.
6. Increment `snapshotVersion` and update safe metadata.

The previous snapshot is never mutated. In-flight automatic replies already holding a context continue with their original documents. Later requests obtain the newly published immutable snapshot. Reload operations do not consume the automatic-reply concurrency counter and do not perform filesystem work inside message handling.

## Failure recovery

Reload failures from invalid JSON/UTF-8, resource limits, missing or inaccessible directories, empty content, unstable sources, or other validation errors reject only the candidate. WhatsApp remains operational and the last known good snapshot remains available; the service does not silently switch to ungrounded responses.

Failures are logged with sanitized error codes and repeated identical failure codes are suppressed. A later successful update logs recovery. Removed or corrected information can therefore remain active after a failed reload. Disable knowledge or stop the application when immediate removal is required.

Initial startup retains the Phase 3.1 fail-safe behavior: an explicitly enabled but invalid knowledge configuration prevents AI listener setup and enters the existing controlled initialization-failure path. Reload failures after successful startup are non-destructive.

## Scheduling and lifecycle

- Self-scheduling `setTimeout` polling prevents overlapping scheduled cycles.
- A shared in-flight promise makes concurrent reload calls idempotent.
- Timers are `unref()`’d where supported so they do not keep the process alive.
- `stopHotReload()` is idempotent, cancels pending timers, marks the service stopping, and awaits an active reload.
- A stopped service cannot publish a candidate that finishes later.
- Startup and shutdown do not create unhandled promise rejections.

Safe metadata includes `enabled`, `hotReloadEnabled`, `available`, document count, total characters, snapshot version, last successful reload timestamp, and last reload status. Document contents and filesystem paths are never included.

## Security considerations

All Phase 3.1 controls remain active: nonrecursive bounded reads, UTF-8 and JSON validation, path containment, hidden/example exclusion, symlink rejection, regular-file checks, and aggregate limits. Knowledge remains data and is never executed or interpreted as configuration. No prompts, messages, credentials, sessions, or document content are logged.

## Automated validation

The hot-reload tests cover configuration activation and bounds, unchanged fingerprints, valid publication, content-equivalent metadata changes, failure preservation, recovery, repeated-error suppression, overlapping reload calls, shutdown during an in-flight reload, idempotent lifecycle, and disabled scheduling. Existing Phase 3.1 loader/service, ContextBuilder, automatic-reply, LLM, and WhatsApp tests remain enabled.

Final automated result: **14 suites passed, 83 tests passed**. `npm ci`, `npm ls --all`, syntax checks, and `git diff --check` passed. No live WhatsApp session, QR scan, LLM request, Groq request, or message send was performed.

## Remaining limitations and Phase 3.4

- Polling latency is bounded by the configured interval but is not guaranteed to be exactly five seconds.
- Files changed and reverted entirely between polls may not be observed.
- Reload is process-local and in-memory; multiple application processes do not coordinate snapshots.
- There is no administrative reload endpoint or manual reload command.
- Phase 3.4 should address operational observability and controlled live validation without exposing knowledge contents or weakening privacy controls.
