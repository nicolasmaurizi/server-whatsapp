# Diagrama de arquitectura general

```mermaid
flowchart LR
    U[WhatsApp users] --> WA[WhatsApp Web integration]
    WA --> APP[Node.js application]
    APP --> AR[Auto Reply Service]
    AR --> CTX[Context Builder]
    KB[(Local Knowledge Base)] --> KS[Knowledge Service]
    KS --> CTX
    CTX --> LLM[LLM provider]
    LLM --> AR
    AR -. optional .-> AD[LLM tool adapter]
    AD --> P[Execution policy]
    P --> AV[Argument validation]
    AV --> EX[Tool executor]
    EX --> RN[Result normalizer]
    RN --> LLM
    EX --> MCP[MCP client manager]
    MCP --> REG[Tool registry]
    MCP --> S1[External MCP server]
    MCP -. local fixture .-> NOV[Noventia demo server]
```

`Node.js application`, `Auto Reply Service`, `Knowledge Service` y la cadena MCP son componentes implementados. El proveedor LLM y los servidores MCP remotos son integraciones configurables; Noventia es una demostración local.
