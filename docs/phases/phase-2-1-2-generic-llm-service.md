# Phase 2.1 & 2.2 — AI Feature Flag and Generic LLM Service

## Overall verdict

**PASS WITH LIMITATIONS.** AI configuration and a provider-independent LLM service are implemented and tested without connecting to WhatsApp or making external LLM requests. AI is disabled by default, no new dependency was added, and the existing WhatsApp endpoints and tests remain unchanged.

## Scope implemented

- Strict environment-based AI feature flag and validated configuration.
- Generic asynchronous `generateResponse` service contract.
- One OpenAI-compatible Chat Completions adapter using native Node `fetch`.
- Provider-independent request validation and normalized responses.
- Timeout, caller cancellation, safe redirect handling, and sanitized error categories.
- Mocked automated tests; no real credentials or paid provider calls.
- No WhatsApp message listener, automatic reply, endpoint, persistence, queue, retry, or conversation memory.

```mermaid
flowchart LR
  Env[Trusted process environment] --> Config[loadAIConfig]
  Config --> Service[LLMService]
  Service --> Validate[Request validation]
  Validate --> Adapter[OpenAICompatibleProvider]
  Adapter --> Fetch[Native fetch + AbortController]
  Fetch --> Provider[Configured HTTPS provider]
  Provider --> Normalize[Sanitized normalized result/errors]
  Normalize --> Service
  WhatsApp[Existing WhatsApp app] -. not connected in this phase .-> Service
```

## Environment variables

`.env.example` contains safe placeholders. The local `.env` file did not exist and was not created. The application start script now uses Node's native `--env-file-if-exists=.env`; secrets remain excluded by `.gitignore`.

| Variable | Default | Validation/behavior |
|---|---|---|
| `AI_AUTO_REPLY_ENABLED` | `false` | Only `true` or `false` accepted; no JavaScript truthiness. |
| `LLM_PROVIDER` | `openai-compatible` | Only the implemented provider identifier is accepted when enabled. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Must be a trusted HTTP(S) URL; remote URLs require HTTPS and cannot contain credentials/query/hash. |
| `LLM_API_KEY` | empty | Required for remote endpoints; omitted for explicitly local HTTP endpoints. |
| `LLM_MODEL` | empty | Required when AI is enabled; model names are not hardcoded. |
| `LLM_TIMEOUT_MS` | `15000` | Integer from 1 to 120,000 milliseconds. |
| `LLM_MAX_OUTPUT_TOKENS` | `500` | Integer from 1 to 8,192. |
| `LLM_TEMPERATURE` | `0.3` | Finite number from 0 to 2. |
| `AI_SYSTEM_PROMPT` | Concise multilingual assistant prompt | Bounded configuration text; never taken from a request. |

When disabled, no model/key is required and `LLMService` does not instantiate a provider or issue network requests. When enabled, configuration errors use `LLM_CONFIGURATION_ERROR` and never include secret values.

## Generic service contract

```javascript
const result = await llmService.generateResponse({
    systemPrompt: 'You are a helpful assistant.',
    messages: [
        { role: 'user', content: 'Hello, how can you help me?' }
    ],
    // Optional: maxOutputTokens, temperature, timeoutMs, signal
});
```

Normalized output:

```javascript
{
    text: 'Generated text',
    provider: 'openai-compatible',
    model: 'configured-model',
    usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
    latencyMs: 850,
    finishReason: 'stop'
}
```

Usage values and finish reason are `null` when the provider does not return them; values are never fabricated. The service accepts `system`, `user`, and `assistant` messages, rejects empty content/unsupported roles/oversized input, and does not mutate caller-provided message objects. Provider URL/model/credentials cannot be selected by a request.

## Provider implementation

`OpenAICompatibleProvider` is the only adapter in this phase. It:

- Posts JSON to `<baseUrl>/chat/completions`, safely handling trailing slashes.
- Sends configured model, system prompt, messages, output-token limit, and temperature.
- Uses native `fetch`, an injected `fetchImpl` in tests, and `AbortController`.
- Sets `redirect: 'manual'` so credentials are not forwarded through unexpected redirects.
- Parses only the expected Chat Completions response shape.
- Does not stream, retry, call tools, execute commands, or make requests during module initialization.

Additional providers can implement the same `generateResponse` adapter contract without changing `LLMService`. Provider-specific capabilities and authentication requirements must be verified separately; compatibility with a particular vendor/model is not claimed by this phase.

## Timeout, cancellation, and errors

Requests use the configured timeout or a bounded request-level timeout. Timeout timers and caller abort listeners are cleaned up. Errors are normalized to:

`LLM_CONFIGURATION_ERROR`, `LLM_DISABLED`, `LLM_INVALID_REQUEST`, `LLM_AUTHENTICATION_ERROR`, `LLM_RATE_LIMIT_ERROR`, `LLM_TIMEOUT_ERROR`, `LLM_CANCELLED`, `LLM_NETWORK_ERROR`, `LLM_PROVIDER_ERROR`, and `LLM_INVALID_RESPONSE`.

HTTP 401/403, 429, 5xx, malformed JSON, missing/empty generated text, network errors, timeout, cancellation, and redirects are covered by tests. Error messages do not include API keys, authorization headers, raw response bodies, prompts, or user message contents.

## Security and privacy controls

- AI defaults to disabled.
- Remote endpoints require HTTPS and credentials; HTTP is accepted only for explicit local development hosts.
- Provider URL and credentials come only from trusted process configuration.
- Request payloads are bounded and generation parameters are validated.
- Redirects are not followed automatically.
- API keys and raw provider payloads are not logged or exposed in normalized errors.
- No real credentials, user messages, WhatsApp sessions, or provider calls were used.

## Files created or modified

- `.env.example`
- `package.json` (native optional `.env` loading in `start` script)
- `README.md` (concise AI configuration section)
- `src/config/ai.config.js`
- `src/config/ai.config.test.js`
- `src/services/llm/llm.errors.js`
- `src/services/llm/llm.provider.js`
- `src/services/llm/llm.service.js`
- `src/services/llm/index.js`
- `src/services/llm/llm.service.test.js`
- `src/services/llm/providers/openai-compatible.provider.js`
- `src/services/llm/providers/openai-compatible.provider.test.js`
- This report.

No dependency or lockfile change was made in this phase.

## Validation

| Check | Result | Detail |
|---|---|---|
| FNM runtime | PASS | Node `v26.13.1`, npm `11.20.0`, FNM-managed executable. |
| `npm ci` | PASS WITH FINDINGS | Reproducible install; pre-existing dependency advisories/deprecation warnings remain. |
| `npm ls --all` | PASS | No required dependency or peer conflict. |
| `npm test -- --runInBand` | PASS | 4 suites, 30 tests passed. |
| Node syntax checks | PASS | All new CommonJS modules and tests. |
| `git diff --check` | PASS | No whitespace errors at validation time. |
| External LLM calls | SKIPPED | All provider requests mocked. |
| WhatsApp connection/session | SKIPPED | Explicitly prohibited and not integrated. |

## Known limitations and remaining risks

- The service is not connected to incoming WhatsApp events; enabling the flag alone does not send automatic replies.
- No retry, queue, persistence, conversation memory, rate limiting, or cost budget exists in this phase.
- OpenAI-compatible behavior is based on the standard Chat Completions shape and is not a certification of any named provider/model.
- The existing application still has the Phase 0 security and lifecycle findings, including unauthenticated HTTP routes; those are outside this phase.
- Dependency vulnerabilities documented in Phase 1 remain unchanged; dependency remediation was explicitly out of scope.

## Recommended Phase 2.3 scope

Before connecting WhatsApp, approve a narrow integration design covering inbound-message event boundaries, per-message timeout/cancellation, response length policy, abuse/cost limits, privacy/retention, failure behavior, and tests that prove disabled AI remains side-effect free. The next phase should add the WhatsApp-to-service orchestration only after explicit approval.
