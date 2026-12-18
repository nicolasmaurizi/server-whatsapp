# Lifecycle de la Knowledge Base

```mermaid
flowchart LR
    DIR[knowledge directory] --> ENUM[Enumerate eligible files]
    ENUM --> F[.md .txt .json .csv]
    F --> V[UTF-8, size, JSON and path validation]
    V --> S[Immutable snapshot]
    S --> C[ContextBuilder]
    C --> L[LLM request]
    S --> POLL[Polling hot reload]
    POLL --> FP[Fingerprint comparison]
    FP -->|changed| CAND[Load stable candidate]
    CAND -->|valid| S
    CAND -->|invalid| LAST[Keep last-known-good snapshot]
    LAST --> C
```

La hot reload es opcional y usa `setTimeout` con intervalo configurable. `KnowledgeLoader` excluye archivos ocultos, `README.md`, nombres `.example.` y symlinks.
