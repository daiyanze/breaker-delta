# Evidence: m6-02b-csp

**pass** · 2 of 2 checks pass · head 4e5f6c64 · plan bbd6543 · lock 390f6bd95aac
2026-12-06T09:00:37.447Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: Found by the security review (#97). (Where the request came from.)
- not covered: #97's fixes add `nosniff`, a referrer policy and `X-Frame-Options`, but a CSP needs an inventory first. (Already done by #97 and tested in `apps/web/test/headers.test.ts`; the inventory is the writer's method, not something a visitor sees.)
- not verified: That means every inline script and style `Document` writes (...), the islands' client files, fonts, images and the analytics endpoint (#155), so the policy breaks nothing. (Check 2 opens every page, desktop and phone, light and dark, waits for islands, fonts and images, and finds no CSP violation. It runs with the visit counters (#155) off, the default: an analytics script or endpoint allowed or blocked by the policy when an editor turns a counter on is not seen.)
- not covered: The risk now is low. Pages are server-rendered by Preact, which escapes text, and model output never reaches a page as HTML. (Context.)
- not verified: Every page sends a CSP with no `unsafe-inline` for scripts (a nonce or hashes instead). (Check 1 asks the local site, the site core the Worker also runs, for every page and shows injected inline script and handler blocked in Chromium. The Cloudflare adapter's answers are not seen.)
- not verified: The screenshot check (#258) and the smoke walk (#73) pass with it, with no CSP violation in the console. (Check 2 runs the smoke walk against the local site, not a Cloudflare preview, and runs `bun run ui:screens`. The screenshot check renders its sheets through a route of its own, so a CSP sent as a header does not reach them; check 2 opens the `/_catalog` pages the sheets are built from as the site sends them and finds no violation there instead.)
- not covered: Depends on #97. (Ordering of work.)

## Request

> [M6-02b] Content-Security-Policy for the site
> 
> ## Summary
> Found by the security review (#97). The site sends no `Content-Security-Policy`. #97's fixes add `nosniff`, a referrer policy and `X-Frame-Options`, but a CSP needs an inventory first. That means every inline script and style `Document` writes (`dangerouslySetInnerHTML` is allowed only there, ADR 0020), the islands' client files, fonts, images and the analytics endpoint (#155), so the policy breaks nothing.
> 
> The risk now is low. Pages are server-rendered by Preact, which escapes text, and model output never reaches a page as HTML. A CSP is defence in depth against a future escaping mistake.
> 
> ## Acceptance criteria
> - [ ] Every page sends a CSP with no `unsafe-inline` for scripts (a nonce or hashes instead).
> - [ ] The screenshot check (#258) and the smoke walk (#73) pass with it, with no CSP violation in the console.
> 
> ## Depends on
> #97

## Project tests: pass

`bun test`

## Passed

### 1-csp-every-page.mjs: pass

Before, at the lock (1):
```
FAIL: 18 problem(s) on 18 pages:
  /: no Content-Security-Policy
  /record: no Content-Security-Policy
  /search: no Content-Security-Policy
  /sources: no Content-Security-Policy
  /echoes: no Content-Security-Policy
  /changes: no Content-Security-Policy
  /search?q=model: no Content-Security-Policy
  /about: no Content-Security-Policy
```
Now (0):
```
PASS: all 18 pages send an enforced CSP without 'unsafe-inline' for scripts; their inline scripts carry fresh nonces or listed hashes, and injected inline script and handler are blocked in Chromium
```

### 2-no-violations.mjs: pass

Before, at the lock (1):
```
FAIL: 36 problem(s):
  desktop light /: no Content-Security-Policy, so nothing to violate
  desktop light /record: no Content-Security-Policy, so nothing to violate
  desktop light /search: no Content-Security-Policy, so nothing to violate
  desktop light /sources: no Content-Security-Policy, so nothing to violate
  desktop light /echoes: no Content-Security-Policy, so nothing to violate
  desktop light /changes: no Content-Security-Policy, so nothing to violate
  desktop light /search?q=model: no Content-Security-Policy, so nothing to violate
  desktop light /about: no Content-Security-Policy, so nothing to violate
  desktop light /privacy: no Content-Security-Policy, so nothing to violate
  desktop light /terms: no Content-Security-Policy, so nothing to violate
```
Now (0):
```
PASS: under the CSP the smoke walk passes, 18 pages (2 views each) and 7 catalog pages show no CSP violation, and the screenshot check passes
```
