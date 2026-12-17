# Phase 2.5 — Controlled End-to-End Functional Validation

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **BLOCKED** for live external validation; automated validation **PASS**.

## Scope and safety boundary

This execution prepared and inspected the controlled validation environment only. No real LLM inference, WhatsApp connection, QR generation, session restoration, message reception, or message sending was performed because the phase requires explicit approval for each live external action. No credentials, QR codes, private messages, full chat identifiers, or session files were read or written.

## Preflight results

| Check | Result | Evidence |
|---|---|---|
| FNM-managed runtime | PASS | `fnm current` and `node --version`: `v26.13.1`. |
| npm version | PASS | `npm --version`: `11.20.0`. |
| Node executable | PASS | `node -p "process.execPath"` returned the FNM multishell Node executable. |
| Git working tree review | PASS WITH LIMITATIONS | Existing Phase 2.1–2.4 changes are uncommitted and were preserved. |
| `.env` inspection | PASS | No local `.env` exists; no credentials were available or displayed. |
| WhatsApp auth/cache inspection | PASS | No `.wwebjs_auth` or `.wwebjs_cache` directory exists; nothing was modified. |
| AI default state | PASS | `.env.example` sets `AI_AUTO_REPLY_ENABLED=false`. |
| Existing tests | PASS | 8 suites, 53 tests passed. |
| `git diff --check` | PASS | No whitespace errors in tracked changes. |

The application entry point remains `index.js`/`server.js`. `server.js` uses `LocalAuth`, initializes the existing client, and registers the AI `message` listener only when validated configuration enables it. The installed `whatsapp-web.js 1.34.8` source was inspected and confirms `message` is the incoming event emitted after filtering `fromMe` messages.

## Required live-test configuration

The safe template is `.env.example`; it contains no credential or chat ID. For a future authorized run, create a local `.env` without committing it:

```dotenv
AI_AUTO_REPLY_ENABLED=false
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://approved-provider.example/v1
LLM_API_KEY=<local-secret-not-shared-in-chat>
LLM_MODEL=<approved-test-model>
LLM_TIMEOUT_MS=15000
LLM_MAX_OUTPUT_TOKENS=500
LLM_TEMPERATURE=0.3
AI_SYSTEM_PROMPT="Respond helpfully and concisely in the user's language."
AI_AUTO_REPLY_MAX_CONCURRENT=1
AI_AUTO_REPLY_CHAT_COOLDOWN_MS=5000
AI_AUTO_REPLY_DEDUP_TTL_MS=600000
AI_AUTO_REPLY_DEDUP_MAX_ENTRIES=10000
AI_AUTO_REPLY_MAX_RESPONSE_CHARS=2000
AI_AUTO_REPLY_ALLOWED_CHAT_IDS=<one-authorized-private-chat-id>
```

The allowlist must contain exactly one explicitly authorized test chat for the end-to-end run. Keep `AI_AUTO_REPLY_ENABLED=false` through connectivity validation. Never print the API key or full chat ID in logs or documentation. A local `.env` is ignored by Git.

## Phase 2.5.A — Standalone LLM smoke test

**Status: BLOCKED — not executed.** No API key or model was available, and explicit approval for real inference was not provided.

The existing service can be exercised in one-request mode after authorization without initializing WhatsApp. The following command uses the existing configuration and service; it does not duplicate provider logic:

```powershell
node --env-file=.env -e "const { loadAIConfig } = require('./src/config/ai.config'); const { createLLMService } = require('./src/services/llm/llm.service'); (async()=>{ const config=loadAIConfig(); if(!config.enabled) throw new Error('Set AI_AUTO_REPLY_ENABLED=true for the authorized smoke test'); const result=await createLLMService(config).generateResponse({ systemPrompt: config.systemPrompt, messages: [{ role: 'user', content: 'Reply with one short sentence introducing yourself.' }] }); console.log(JSON.stringify({ provider: result.provider, model: result.model, latencyMs: result.latencyMs, usage: result.usage, status: result.text ? 'text-generated' : 'empty' })); })().catch(error=>{ console.error(error.code || 'LLM_SMOKE_TEST_FAILED'); process.exitCode=1; })()"
```

Expected sanitized output contains only provider, configured model, latency, token usage when returned, and a text status. It must make at most one request. This command must not be run until the provider, model, cost, and credential use are explicitly approved.

## Phase 2.5.B — WhatsApp connectivity validation

**Status: BLOCKED — not executed.** No real WhatsApp connection, QR, or session was initiated.

After explicit approval, with AI still disabled:

```powershell
Copy-Item .env.example .env
# Fill only approved provider-independent values; keep AI_AUTO_REPLY_ENABLED=false.
npm run start
```

Validate manually that the existing client becomes ready or displays its QR at the existing `/qr` route. Do not delete or replace `.wwebjs_auth`, do not scan a production account, and do not send a message automatically. Stop after confirming readiness, incoming-event eligibility, stable message ID extraction, and original chat ID extraction in sanitized diagnostics.

## Phase 2.5.C — End-to-end automatic reply validation

**Status: BLOCKED — not executed.** It requires successful authorized completion of A and B, one approved private test chat, real inference approval, and permission to enable replies.

Controlled procedure:

1. Set `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` to the single authorized private test chat ID.
2. Set `AI_AUTO_REPLY_ENABLED=true` and verify the provider/model/key locally without printing them.
3. Start the application with `npm run start` and wait for readiness.
4. Manually send one synthetic message: `Hello. Please introduce yourself in one short sentence.`
5. Verify one eligible event, one LLM request, one normalized text result, and one reply sent to the original chat ID.
6. Verify no duplicate reply, no processing of outgoing messages, no inference for non-allowlisted chats, and no sensitive values in logs.
7. Stop the application and set `AI_AUTO_REPLY_ENABLED=false` again. Do not retry ambiguous WhatsApp delivery failures.

No unsolicited, bulk, group, multimedia, or unrelated-contact testing is permitted.

## Actual live results

| Validation | Status | Actual result |
|---|---|---|
| Standalone LLM inference | BLOCKED | No credentials/model and no approval for real provider calls. |
| Provider authentication/compatibility | BLOCKED | Not tested; mocked tests do not establish live provider compatibility. |
| WhatsApp initialization/readiness | BLOCKED | No real connection or QR/session operation performed. |
| Incoming private message reception | BLOCKED | No real message received. |
| Automatic reply end-to-end | BLOCKED | No real inference or message send performed. |

## Automated validation

| Command/check | Result |
|---|---|
| `npm test -- --runInBand` | PASS — 8 suites, 53 tests. |
| FNM runtime verification | PASS — Node `v26.13.1`, npm `11.20.0`. |
| Existing application contracts | PASS at mocked test level; `/qr` and `/send` regression tests pass. |
| Syntax validation | PASS for application and Phase 2 modules. |
| `git diff --check` | PASS. |
| Real LLM call | SKIPPED/BLOCKED. |
| Real WhatsApp session | SKIPPED/BLOCKED. |

## Remaining blockers and limitations

- Explicit approval is required before any real LLM inference, WhatsApp connection, QR scan, or message send.
- No provider credentials, model selection, or authorized private chat ID is present locally.
- Mocked tests verify orchestration but cannot prove live provider authentication, model availability, WhatsApp readiness, or delivery.
- The working tree contains uncommitted Phase 2.1–2.4 changes; these were preserved and no commit was created.
- No production deployment, public exposure, dependency update, or code refactor was performed.

## Reproduction commands

Safe automated validation:

```powershell
fnm current
node --version
npm --version
node -p "process.execPath"
npm test -- --runInBand
git diff --check
```

Live commands are intentionally documented above but must remain unexecuted until explicit authorization is provided.
