# Fronteras de seguridad

```mermaid
flowchart LR
    T[Trusted application config<br/>env + local config] --> AUTH[Authorization boundaries]
    U[Untrusted WhatsApp message] --> EL[Eligibility/dedup/allowlist]
    Q[Untrusted LLM tool proposal] --> AUTH
    X[Untrusted MCP metadata/result] --> VAL[Registry/schema/result validation]
    EL --> CTX[Bounded context]
    AUTH --> EXEC[Execution budget + executor]
    VAL --> EXEC
    CRED[Bearer/API credentials] --> ISO[Credential isolation<br/>not logged or sent to WhatsApp]
    EXT[External LLM/MCP services] --> ISO
    EXEC --> EXT
    CTX --> EXT
```

Limitaciones existentes: `/send` y `/qr` no tienen autenticación; las instrucciones en mensajes, documentos o resultados pueden intentar prompt injection; annotations read-only no garantizan inmutabilidad remota; la cancelación local no prueba la detención remota; no existe ledger durable de auditoría.
