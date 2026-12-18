# Diagrama MCP

```mermaid
flowchart LR
    CFG[config/mcp.json<br/>ignored local config] --> CM[MCPManager]
    CM --> C1[Streamable HTTP client 1]
    CM --> C2[Streamable HTTP client 2]
    C1 --> D[Discovery + pagination]
    C2 --> D
    D --> R[Immutable tool registry]
    R --> A[LLM tool adapter]
    A --> P[Execution policy]
    P --> V[Ajv argument validator]
    V --> B[Execution budget]
    B --> X[Tool executor]
    X --> N[Result normalizer]
    N --> CONT[LLM continuation]
    C1 --> E1[External MCP server]
    C2 -. local .-> E2[Noventia demo server]
```

Discovery puede operar sin ejecución. La ejecución exige `AI_MCP_EXECUTION_ENABLED=true`, una política `read-only` por herramienta y chats autorizados.
