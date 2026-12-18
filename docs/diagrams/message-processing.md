# Secuencia de procesamiento de mensajes

```mermaid
sequenceDiagram
    participant W as WhatsApp Web
    participant H as Incoming handler
    participant A as AutoReplyService
    participant K as Knowledge snapshot
    participant C as ContextBuilder
    participant L as LLM provider
    participant P as Policy/validator
    participant M as MCP executor

    W->>H: incoming private text
    H->>A: normalized message
    A->>A: eligibility, allowlist, dedup, cooldown, capacity
    A->>K: read immutable snapshot
    K-->>A: documents/availability
    A->>C: system prompt + knowledge + user text
    C-->>A: bounded context
    A->>L: initial request
    alt no tool calls
        L-->>A: final text
        A->>W: WhatsApp response
    else tool-call proposal
        L-->>A: structured tool calls
        A->>P: chat, registry, allowlist, read-only, arguments
        P-->>A: authorized calls
        A->>M: bounded MCP calls
        M-->>A: normalized results
        A->>L: one continuation with tool messages
        L-->>A: final text
        A->>W: WhatsApp response
    end
```

Una propuesta no autorizada no llega al ejecutor. Los argumentos y resultados se validan antes de incorporarlos al contexto de continuación.
