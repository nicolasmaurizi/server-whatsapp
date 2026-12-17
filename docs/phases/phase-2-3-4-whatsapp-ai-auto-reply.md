# Phase 2.3 & 2.4 — Incoming WhatsApp Messages and AI Automatic Replies

## Overall verdict

**PASS WITH LIMITATIONS.** Optional AI automatic replies are integrated with the existing `whatsapp-web.js` client while remaining disabled by default. Only eligible incoming private text messages are considered. The implementation uses the existing generic LLM service, sends replies only to the original chat identifier, and bounds duplicate processing, per-chat activity, cooldown, and global concurrency. All validation is mocked; no WhatsApp account, session, QR, real LLM provider, or real message was used.

## Implementation summary

The installed `whatsapp-web.js 1.34.8` source confirms that `message` is emitted only for messages where `fromMe` is false, after `message_create`; the integration uses the preferred `message` event. `server.js` loads validated AI configuration, creates `AutoReplyService`, registers one handler before `client.initialize()`, and leaves the existing `/send` and `/qr` behavior unchanged.

```mermaid
flowchart LR
  Client[whatsapp-web.js Client] --> Handler[message event handler]
  Handler --> Eligibility[Private text eligibility]
  Eligibility --> AutoReply[AutoReplyService]
  AutoReply --> Dedup[Bounded in-memory deduplication]
  AutoReply --> Limits[Per-chat cooldown + global concurrency]
  AutoReply --> LLM[Existing generic LLMService]
  LLM --> Provider[OpenAI-compatible adapter]
  AutoReply --> Sender[Original chatId sender]
  Sender --> Client
```

```mermaid
sequenceDiagram
  participant W as WhatsApp client
  participant H as Incoming handler
  participant A as AutoReplyService
  participant L as Generic LLM service
  participant S as WhatsApp sender

  W->>H: message(Message)
  H->>H: Check fromMe/status/group/type/body/chat ID
  alt ineligible, duplicate, cooldown, or capacity full
    H-->>W: Ignore safely
  else eligible private text
    H->>A: messageId, chatId, text
    A->>A: Atomically claim dedup + limits
    A->>L: systemPrompt + user text only
    L-->>A: normalized text result
    A->>A: Validate non-empty and max response length
    A->>S: sendMessage(original chatId, generated text)
    S-->>W: Plain text reply
  end
```

## Eligibility rules

Accepted only when all conditions hold:

- `fromMe` and `message.id.fromMe` are false.
- Message type is exactly `chat`.
- Message body is non-empty text.
- Stable `message.id._serialized` exists.
- Chat identifier is a recognized private form: `@c.us`, `@lid`, or `@s.whatsapp.net`.
- Chat is not a group (`@g.us`), status/broadcast (`status@broadcast`/`@broadcast`), or channel (`@newsletter`).
- Optional `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` is empty or contains the exact original chat ID.

Images, captions, audio, voice notes, video, documents, stickers, protocol/system messages, groups, channels, broadcasts, status messages, and malformed events are ignored. No contact lookup or phone-number reconstruction occurs.

## Automatic reply processing

`AutoReplyService` receives only `{ messageId, chatId, text }`. It sends the configured system prompt and the original text as one `user` message to the existing LLM service. Chat IDs, phone numbers, contact names, WhatsApp credentials, and session state are not sent to the LLM. The generated normalized `text` must be a non-empty string and must not exceed `AI_AUTO_REPLY_MAX_RESPONSE_CHARS`; invalid or oversized results are skipped.

The response destination is always the trusted `chatId` extracted from the incoming WhatsApp message. LLM output cannot select a destination or trigger another action. No media, links-as-actions, interactive messages, or response splitting are implemented.

## Configuration

Added variables:

| Variable | Default | Purpose |
|---|---:|---|
| `AI_AUTO_REPLY_MAX_CONCURRENT` | `3` | Maximum simultaneous LLM requests. |
| `AI_AUTO_REPLY_CHAT_COOLDOWN_MS` | `5000` | Minimum interval between accepted replies for one chat. |
| `AI_AUTO_REPLY_DEDUP_TTL_MS` | `600000` | In-memory duplicate claim lifetime. |
| `AI_AUTO_REPLY_DEDUP_MAX_ENTRIES` | `10000` | Maximum tracked message claims. |
| `AI_AUTO_REPLY_MAX_RESPONSE_CHARS` | `2000` | Maximum generated response length. |
| `AI_AUTO_REPLY_ALLOWED_CHAT_IDS` | empty | Exact comma-separated private chat ID allowlist; recommended for controlled testing. |

`AI_AUTO_REPLY_ENABLED=false` remains the default. When disabled, `server.js` does not instantiate the LLM service or register a `message` listener, and no LLM credentials/model are required.

## Deduplication, cooldown, and concurrency

- `MessageDeduplication.claim()` is synchronous and runs before the first asynchronous operation.
- Claims are retained for the configured TTL even after success or failure, preventing duplicate replies and ambiguous-send retries.
- Expired entries are cleaned during claims; the map refuses new entries at its configured maximum.
- At most one request is active for a chat; a global active counter enforces the concurrency limit.
- Accepted chats enter cooldown immediately. Capacity, cooldown, duplicate, allowlist, and shutdown skips are safe and do not invoke the LLM.
- `finally` always releases active/in-flight state after LLM or WhatsApp send failures.
- `shutdown()` prevents new processing. The implementation does not persist deduplication across restarts and does not automatically retry ambiguous sends.

These controls reduce loops and duplicate work but cannot reliably detect messages generated by an independent external bot. In-memory claims also do not protect across multiple processes or restarts.

## Error handling and privacy

The handler catches asynchronous failures so they do not become unhandled rejections or terminate the WhatsApp process. LLM and send failures produce sanitized operational logs and no fallback WhatsApp message. Operational logs use event names, reasons, and normalized error codes only; they do not include message bodies, generated responses, full chat IDs, phone numbers, API keys, headers, QR codes, or session credentials.

When enabled, eligible message content is transmitted to the configured LLM provider. The allowlist is recommended for initial testing. No retry, queue, database, Redis, persistence, memory, agent, tool calling, or multi-tenant behavior was added.

## Files created or modified

- `server.js`: optional service/listener integration; existing routes unchanged.
- `server.test.js`: regression assertion that disabled AI does not register a message listener.
- `src/config/ai.config.js`: bounded auto-reply configuration.
- `src/config/ai.config.test.js`: limits and allowlist validation tests.
- `src/services/auto-reply/message-deduplication.js` and test.
- `src/services/auto-reply/auto-reply.service.js` and test.
- `src/handlers/incoming-message.handler.js` and test.
- `.env.example`: auto-reply configuration placeholders.
- `README.md`: activation and controlled testing configuration.
- This report.

No dependency was added or updated. No existing WhatsApp session or authentication state was modified.

## Validation results

| Check | Result | Detail |
|---|---|---|
| FNM runtime | PASS | Node `v26.13.1`, npm `11.20.0`. |
| `npm ci` | PASS WITH FINDINGS | Reproducible install; pre-existing dependency advisories/deprecation warnings remain. |
| `npm ls --all` | PASS | No required dependency or peer conflict. |
| `npm test -- --runInBand` | PASS | 7 suites, 52 tests passed. |
| Node syntax checks | PASS | New modules and existing entry points. |
| `git diff --check` | PASS | No whitespace errors at validation time. |
| Real WhatsApp connection/session | SKIPPED | Explicitly prohibited. |
| Real QR generation/message | SKIPPED | Explicitly prohibited. |
| Real LLM provider call | SKIPPED | All fetch/provider calls mocked. |

## Controlled manual testing instructions

No manual test was executed. After explicit approval, use a disposable non-production account and a local/mock OpenAI-compatible endpoint:

1. Copy `.env.example` to `.env`.
2. Set `AI_AUTO_REPLY_ENABLED=true`, a local `LLM_BASE_URL`, a test model, and an allowlist containing one private chat ID.
3. Start with `npm run start`; verify configuration and listener logs without exposing secrets.
4. Send one plain text message from the allowlisted private chat and verify one reply to that exact chat.
5. Repeat the same event/message ID in a mocked or controlled test and verify no duplicate reply.
6. Verify group, media, status, channel, non-allowlisted, and `fromMe` messages are ignored.
7. Stop the process and confirm no real production session or credentials were altered.

Do not use a production account, real paid provider, unbounded allowlist, or real customer messages for this validation.

## Known limitations and recommended Phase 2.5 scope

- No durable deduplication or cross-process ownership; horizontal scaling is not supported by this in-memory control.
- No delivery acknowledgment or retry; ambiguous WhatsApp send failures are intentionally not retried.
- No conversation history, memory, batching, queue, cost budget, or external bot-loop detection.
- Existing application security findings remain outside this phase.
- Real provider/model and real WhatsApp compatibility remain unverified.

Phase 2.5 should be a controlled staging validation and operational review: verify one disposable account, a local or approved low-cost LLM endpoint, allowlist behavior, lifecycle shutdown, send failure behavior, rate/cost limits, and privacy/retention approval before any broader use.

No commit was created and no remote push was performed.
