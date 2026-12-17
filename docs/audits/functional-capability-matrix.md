# Functional Capability Matrix

Evidence refers to the current repository at commit `d5d1f7a`; absence means no supporting implementation was found.

| Capability | Status | Evidence / limitation |
|---|---|---|
| Connect one WhatsApp account | IMPLEMENTED | `server.js:10-29`; singleton `Client` with `LocalAuth` and `initialize()`. |
| QR generation/display | IMPLEMENTED | `server.js:15-22,50-63`; QR data URL held in memory and embedded in HTML. |
| Session persistence | PARTIALLY IMPLEMENTED | `LocalAuth` at `server.js:11`; local directory ignored by Git, no backup/encryption/recovery contract. |
| Session restoration after restart | NOT VERIFIED | Library may restore local state; no safe restart test or deployment volume is present. |
| Text sending | IMPLEMENTED | `POST /send`, `server.js:31-48`; only one plain-text call. |
| Number validation/normalization | PARTIALLY IMPLEMENTED | Appends `@c.us`; does not validate country/phone format or prevent malformed IDs. |
| Receiving messages | NOT IMPLEMENTED | README claim is unsupported; no `message` listener in source. |
| Images/audio/video/documents | NOT IMPLEMENTED | No media endpoint or `MessageMedia` usage. |
| Voice messages | NOT IMPLEMENTED | No implementation. |
| Replies/quotations | NOT IMPLEMENTED | No quoted message input or call. |
| Delivery/read receipts | NOT IMPLEMENTED | No status event or persistence. |
| Contacts | NOT IMPLEMENTED | No contact route or storage. |
| Groups | NOT IMPLEMENTED | No group route or management code. |
| Message history | NOT IMPLEMENTED | No database, cache, or history route. |
| Interactive messages | NOT IMPLEMENTED | No implementation. |
| Message templates | NOT IMPLEMENTED | No Cloud API/template contract. |
| Scheduled messages | NOT IMPLEMENTED | No scheduler/worker. |
| Bulk messaging | NOT IMPLEMENTED | Single request sends one message; no batch API. |
| Automated responses | NOT IMPLEMENTED | No inbound listener/command handler. |
| Chatbot | NOT IMPLEMENTED | No conversation state or bot engine. |
| Conversation management | NOT IMPLEMENTED | No conversation model or assignment state. |
| Webhooks inbound/outbound | NOT IMPLEMENTED | No webhook routes or signature verification. |
| Multi-account | NOT IMPLEMENTED | One module-level client and one implicit LocalAuth id. |
| Multi-device | NOT VERIFIED | No device management or explicit policy. |
| Multi-tenant | NOT IMPLEMENTED | No tenant identity, authorization, or isolation. |
| External API access | PARTIALLY IMPLEMENTED | Two unauthenticated HTTP endpoints; no versioning or client auth. |
| AI/LLM integration | NOT IMPLEMENTED | No provider or model dependency. |
| Health/readiness | NOT IMPLEMENTED | No `/health` or `/ready`; `/qr` is not a health contract. |
| Rate limiting/abuse controls | NOT IMPLEMENTED | No middleware or quotas. |
| Observability | PARTIALLY IMPLEMENTED | Console logs for QR/ready/errors only; no structured logs, metrics, tracing, or correlation IDs. |
