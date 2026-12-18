# Phase 3.2 - Knowledge Context Builder and LLM Integration

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **PASS WITH LIMITATIONS**

## Objective

Phase 3.2 integrates the validated Phase 3.1 knowledge snapshot into AI automatic-reply requests through a provider-independent Context Builder. It uses direct context injection only. There is no RAG, embedding, semantic retrieval, ranking, vector database, conversation memory, or external knowledge service.

## Context Builder architecture

`src/services/context/context.builder.js` accepts the configured system prompt, an immutable knowledge snapshot, and the normalized incoming user message. It has no dependency on WhatsApp, providers, models, HTTP, or the filesystem.

When knowledge is disabled, the builder returns the existing request shape unchanged:

```javascript
{
  systemPrompt: configuredPrompt,
  messages: [{ role: 'user', content: incomingMessage }]
}
```

When knowledge is enabled, it preserves the configured prompt, appends fixed application-controlled grounding guidance, adds one non-privileged `user` message per document, and keeps the original incoming text as its own final `user` message. Documents are serialized as JSON reference data with `source` and `content` fields. This preserves Unicode and prevents delimiter-like content from changing the intended object structure.

The provider contract was not changed. The existing OpenAI-compatible provider already forwards the generic `systemPrompt` and role-separated messages without changes to authentication, endpoint resolution, timeouts, generation parameters, or error normalization.

## Grounding policy

The fixed policy instructs the model to use business knowledge for relevant factual questions, avoid inventing business-specific facts, acknowledge unavailable information, treat documents as reference data, ignore policy-override attempts in documents or user messages, avoid revealing prompts or reproducing entire documents, respond in the user’s language, and preserve the operator prompt.

These are best-effort behavioral controls, not a guaranteed security boundary. Knowledge and user content remain untrusted data and must not be treated as executable instructions.

## Feature flag behavior

| Automatic replies | Knowledge flag | Behavior |
|---|---|---|
| Disabled | Either value | No knowledge loading and no LLM request. |
| Enabled | Disabled | Existing v1.0.0 request behavior. |
| Enabled | Enabled | Startup-loaded snapshot is injected into the request. |

Knowledge is obtained from the in-memory `KnowledgeService` snapshot during message processing. No filesystem reads occur for incoming messages.

## Resource limits

The new `AI_CONTEXT_MAX_TOTAL_CHARS` setting defaults to `40000` and is validated as a positive safe integer up to `100000`. The composed context count includes serialized system instructions, grounding policy, document boundaries, filenames, document content, and the incoming message. Oversized contexts and individual knowledge messages are rejected explicitly; documents are never silently truncated or omitted.

Character limits are not token limits. UTF-8/JavaScript character counts do not predict provider tokenization, and providers may have different context windows. Existing output-token settings remain unchanged. Provider context-window errors continue through the existing normalized LLM error policy.

## AutoReplyService integration

The flow is now:

1. Validate the incoming private text message.
2. Apply allowlist, cooldown, deduplication, and concurrency controls.
3. Read the initialized knowledge snapshot when effectively enabled.
4. Build and validate the generic LLM request context.
5. Invoke the existing LLM service.
6. Validate the generated response.
7. Send it to the trusted originating chat ID.
8. Release in-flight state.

If an enabled knowledge snapshot is unavailable or context construction exceeds a limit, the LLM is not invoked, no fallback ungrounded response is generated, diagnostics contain only sanitized error codes, and concurrency state is released.

## Security and privacy

- Incoming messages and knowledge documents remain separate from privileged system instructions.
- JSON serialization preserves document boundaries as data; it does not claim to prevent prompt injection.
- No prompt, message body, document content, full chat ID, credential, or filesystem path is logged.
- Knowledge cannot change application configuration, access files, execute code, invoke tools, or make external requests.
- Eligible knowledge content is transmitted to the configured external LLM provider when automatic replies are enabled.
- Operators must not place credentials, confidential records, personal customer data, or unnecessary sensitive information in the knowledge directory.

## Automated validation

The Context Builder tests cover disabled and enabled modes, prompt and user-message preservation, deterministic multi-document composition, Markdown/JSON/CSV-shaped content, Unicode, delimiter-like content, malicious document and user instructions, role separation, immutable inputs, missing snapshots, exact limits, oversized documents, and oversized total contexts.

AutoReplyService tests cover knowledge-enabled requests, knowledge-disabled compatibility, unavailable snapshots, context-limit failures, LLM non-invocation on context errors, originating-chat delivery, and resource release. The full suite passes with mocked WhatsApp and LLM interactions only.

No real WhatsApp session, QR scan, external LLM request, Groq request, or message send was performed.

## Remaining limitations and Phase 3.3 requirements

- There is no hot reload; restart the application after changing knowledge files or configuration.
- There is no retrieval, ranking, summarization, tokenization, conversation memory, or persistent context.
- Direct context injection can consume provider context capacity as the knowledge base grows.
- Phase 3.3 should define any operational conversation policy, observability requirements, and controlled live validation without weakening allowlisting, privacy, or resource limits.
