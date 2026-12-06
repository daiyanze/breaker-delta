# Coverage: m6-02b-csp

Sentences of REQUEST.md that no check proves, or whose check cannot see the real thing.

- not covered: Found by the security review (#97). (Where the request came from.)
- not covered: #97's fixes add `nosniff`, a referrer policy and `X-Frame-Options`, but a CSP needs an inventory first. (Already done by #97 and tested in `apps/web/test/headers.test.ts`; the inventory is the writer's method, not something a visitor sees.)
- not verified: That means every inline script and style `Document` writes (...), the islands' client files, fonts, images and the analytics endpoint (#155), so the policy breaks nothing. (Check 2 opens every page, desktop and phone, light and dark, waits for islands, fonts and images, and finds no CSP violation. It runs with the visit counters (#155) off, the default: an analytics script or endpoint allowed or blocked by the policy when an editor turns a counter on is not seen.)
- not covered: The risk now is low. Pages are server-rendered by Preact, which escapes text, and model output never reaches a page as HTML. (Context.)
- not verified: Every page sends a CSP with no `unsafe-inline` for scripts (a nonce or hashes instead). (Check 1 asks the local site, the site core the Worker also runs, for every page and shows injected inline script and handler blocked in Chromium. The Cloudflare adapter's answers are not seen.)
- not verified: The screenshot check (#258) and the smoke walk (#73) pass with it, with no CSP violation in the console. (Check 2 runs the smoke walk against the local site, not a Cloudflare preview, and runs `bun run ui:screens`. The screenshot check renders its sheets through a route of its own, so a CSP sent as a header does not reach them; check 2 opens the `/_catalog` pages the sheets are built from as the site sends them and finds no violation there instead.)
- not covered: Depends on #97. (Ordering of work.)
