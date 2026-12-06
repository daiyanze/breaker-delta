[M6-02b] Content-Security-Policy for the site

## Summary
Found by the security review (#97). The site sends no `Content-Security-Policy`. #97's fixes add `nosniff`, a referrer policy and `X-Frame-Options`, but a CSP needs an inventory first. That means every inline script and style `Document` writes (`dangerouslySetInnerHTML` is allowed only there, ADR 0020), the islands' client files, fonts, images and the analytics endpoint (#155), so the policy breaks nothing.

The risk now is low. Pages are server-rendered by Preact, which escapes text, and model output never reaches a page as HTML. A CSP is defence in depth against a future escaping mistake.

## Acceptance criteria
- [ ] Every page sends a CSP with no `unsafe-inline` for scripts (a nonce or hashes instead).
- [ ] The screenshot check (#258) and the smoke walk (#73) pass with it, with no CSP violation in the console.

## Depends on
#97
