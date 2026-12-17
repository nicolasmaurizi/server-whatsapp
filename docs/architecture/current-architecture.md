# Current Architecture

## Components

| Component | Responsibility | Evidence |
|---|---|---|
| `index.js` | Fixed-port HTTP listener | `index.js:1-4` |
| `server.js` / Express | JSON parsing and two HTTP routes | `server.js:5-6,31-63` |
| `whatsapp-web.js Client` | Browser-backed WhatsApp Web session and send operation | `server.js:2,10-29,39-43` |
| `LocalAuth` | Library-managed local authentication state | `server.js:10-12`; `.gitignore:4-5` |
| Puppeteer | Headless browser transport | `server.js:12`; lockfile dependency graph |
| `qrcode` | QR text to data URL | `server.js:3,15-21` |
| Jest/Supertest | Mocked route tests | `server.test.js:1-38` |

There is no database, queue, worker, WebSocket interface, webhook, media store, external provider adapter, or CI/deployment layer.

## Interfaces

| Method | Route | Auth | Input | Output/side effect | Validation/errors |
|---|---|---|---|---|---|
| `POST` | `/send` | None | JSON `number`, `message` | Calls singleton `client.sendMessage`; 200 `{status}` | 400 if either value is falsy; 500 for any send exception. |
| `GET` | `/qr` | None | None | HTML page containing current QR data URL, or status HTML | Always 200; QR is absent while connected or before generation. |

No route is versioned. The app is exported for tests (`server.js:65`) and started only by `index.js`.

## Data flow

```mermaid
sequenceDiagram
  participant U as HTTP caller
  participant A as Express app
  participant C as whatsapp-web.js Client
  participant P as Puppeteer/WhatsApp Web
  participant S as LocalAuth filesystem

  Note over A,C: Importing server.js creates and initializes C
  C->>P: Launch headless browser
  C->>S: Read/write local auth state
  P-->>C: QR event
  C->>C: Convert QR to in-memory data URL
  U->>A: GET /qr
  A-->>U: HTML with QR or no-QR message
  U->>A: POST /send {number,message}
  A->>C: sendMessage(chatId,message)
  C->>P: Automate WhatsApp Web
  P-->>C: Promise resolution/rejection
  C-->>A: result/error
  A-->>U: 200 status or generic 500
```

## Lifecycle and failure behavior

- Startup is a module-load side effect; initialization is not awaited and there is no startup readiness state.
- QR state is process memory and disappears on process restart.
- `ready` clears QR state, but disconnection/auth failure/reconnect events are not handled.
- A send is synchronous from the HTTP caller's perspective until the library promise settles; there is no timeout or durable queue.
- Error output is console-only; callers receive no machine-readable error code or correlation ID.
- The single client and implicit LocalAuth identity make horizontal scaling unsafe: replicas may race over one session and duplicate or lose sends.

## Current-state conclusion

The architecture is an executable demo/adapter, not a service boundary. It can be retained temporarily behind a private network and authenticated gateway, but its global client, local session state, and synchronous send path must be isolated before supporting multiple accounts or business-critical traffic.
