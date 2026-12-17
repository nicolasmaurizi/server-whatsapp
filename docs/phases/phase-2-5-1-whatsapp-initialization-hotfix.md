# Phase 2.5.1 - WhatsApp Web Initialization Timeout Diagnosis and Hotfix

**Date:** 2026-12-17
**Repository:** `C:\repos\server-whatsapp`
**Verdict:** **PASS WITH LIMITATIONS**

## Scope and safety boundary

This phase diagnosed the reported WhatsApp Web initialization timeout and added only controlled application-level failure handling. No dependency was upgraded, no `node_modules` file was edited, no WhatsApp connection or QR scan was attempted, and no LLM request was made. Existing `.env` and WhatsApp authentication state were preserved and not inspected or displayed.

## Observed failure

The reported startup failure was:

```text
TimeoutError: Waiting failed: 30000ms exceeded
    at CdpPage.waitForFunction
    at Client.inject (.../whatsapp-web.js/src/Client.js:139)
```

The installed `whatsapp-web.js` source was inspected. Version `1.34.8` still waits for `WAWebSocketModel.Socket.state` during `Client.inject`, which matches the failing path.

## Root-cause diagnosis

The upstream issue [#201988](https://github.com/wwebjs/whatsapp-web.js/issues/201988) documents a WhatsApp Web change in which unauthenticated sessions are redirected to `/login/` and `WAWebSocketModel` is unavailable. That makes the current `Client.inject` wait until its timeout. The issue also reports that increasing `authTimeoutMs` does not resolve this condition.

The upstream correction is represented by [PR #201990](https://github.com/wwebjs/whatsapp-web.js/pull/201990) and [commit 38eb45b](https://github.com/wwebjs/whatsapp-web.js/commit/38eb45b). The correction observes `WAWebBackendEventBus` and is merged to upstream `main`, but it is not included in the latest stable npm package. The latest stable release remains `whatsapp-web.js 1.34.8`, so a normal compatible package update is not available for this fix.

## Resolution strategy

The following options were considered:

1. Updating to a stable npm release containing the fix: unavailable; no such stable release exists.
2. Installing the upstream fork or applying a persistent patch: technically relevant, but not applied because it would introduce an unreviewed non-registry dependency or maintained patch and requires explicit approval.
3. Pinning an older WhatsApp Web build: described as a temporary workaround in the upstream issue, but not applied because builds can expire and it would add operational fragility.
4. Increasing `authTimeoutMs`: not applied because it does not address the missing `WAWebSocketModel` condition.

The implemented hotfix is deliberately limited to safe failure containment:

- initialization rejections are caught instead of becoming unhandled promise rejections;
- the client is cleaned up when it exposes `destroy()`;
- the application records `failed` initialization state;
- `/qr` reports initialization failure instead of misleadingly reporting that the client is merely pending;
- diagnostics log only the error class, not the full error text or potentially sensitive browser details.

This improves observability and process behavior but does not restore fresh QR initialization against the affected WhatsApp Web build. Live readiness therefore remains blocked pending an approved stable release, reproducible patch, or another explicitly authorized compatibility strategy.

## Files changed

- `server.js` - bounded initialization failure handling and status reporting.
- `server.test.js` - mock cleanup method for the existing test client.
- `server-initialization.test.js` - regression coverage for rejected initialization, cleanup, sanitized logging, and `/qr` status.
- `docs/phases/phase-2-5-1-whatsapp-initialization-hotfix.md` - diagnosis, decision record, and validation results.

No `package.json`, `package-lock.json`, dependency, session, credential, or application feature changes were made.

## Validation

The safe checks completed as follows:

| Check | Result |
|---|---|
| FNM runtime | PASS - Node `v26.13.1`, npm `11.20.0`. |
| `npm ci` | PASS - 499 packages installed; no package files changed by installation. |
| `npm ls --all` | PASS - dependency tree resolved; only optional dependencies are unmet. |
| `npm test -- --runInBand` | PASS - 9 suites, 54 tests. |
| Node syntax checks | PASS - `server.js`, `server.test.js`, and `server-initialization.test.js`. |
| `git diff --check` | PASS. |
| `npm outdated` | PASS - no outdated packages reported. |
| `npm audit` | 35 vulnerabilities: 21 moderate, 13 high, 1 critical. |
| `npm audit --omit=dev` | 19 vulnerabilities: 5 moderate, 13 high, 1 critical. |

Live WhatsApp startup, QR generation, session restoration, real message handling, and LLM calls were not executed. Those operations require explicit authorization and would not establish that the dependency-level root cause is fixed without an approved compatibility patch.

## Remaining compatibility issue

Fresh unauthenticated WhatsApp Web initialization can still time out with stable `whatsapp-web.js 1.34.8` when WhatsApp Web serves the affected login flow. The remaining resolution requires either a stable upstream release containing the `WAWebBackendEventBus` correction or explicit approval to evaluate a reproducible fork/patch strategy. No such strategy was silently introduced in this phase.
