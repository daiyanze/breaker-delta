# Coverage: subscribe (#81)

Checks run local mode (`bun apps/local/start.ts`, fixture set `busy`, whose
site sends mail so the footer shows the form) and act as a browser with no
script; stored values are read back from the private database under
`BD_DATA_DIR`. The contract the checks rely on is written at the top of
`local.ts`.

- not covered: The form is hidden when no delivery method is configured (#156). (Left to #82 by the PR's logged scope; no check.)
- not covered: Sending the confirmation email (left to #82 by the PR's logged scope). The checks make the confirm link themselves with `makeConfirmToken` and local mode's secret; no check sees an email.
- not verified: Double opt-in (the confirmation link is valid for 48 hours). (Check 3 shows 47 hours accepted and 49 hours refused on local mode; the Cloudflare Worker, its secret and the D1 private database are not run.)
- not verified: One-click unsubscribe. (Check 6 opens the link with a GET as from an email client on local mode; the RFC 8058 `List-Unsubscribe-Post` header of a real email does not exist yet, #82/#83.)
- not verified: Rate limit. (Check 7 floods from one local client; the size of the limit, that it is a setting, its period, and limits per address or on Cloudflare are not checked.)
- not verified: Bot check. (Check 8 stands in for a bot with a script that fills every field at once; real bots are not run.)
- not verified: The site has no code path that can read an email address. (Check 1 probes every subscription route with tokens the pipeline did not issue and greps apps/web for the private database's names; it cannot prove the absence of every possible path, nor see the Cloudflare service binding's methods.)
- not verified: Unconfirmed addresses receive no digest. (No digest is sent yet, #83; check 2 reads the recipients query the digest is to use.)
- not covered: Pages: #145, #148, #149. (Their look is those issues' checks; here only their forms and the stored result are used.)
- not covered: Depends on M1-02, #271 (in place of M3-01, #56: ADR 0020). (History, not behaviour.)
- not covered: Definition of done: `bun run check` passes; rule changes are tested; no invariant in `CLAUDE.md` is broken. (Process, run by the writer and review.)
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges. (Not behaviour.)
- not covered: Updated 2026-11-21: aligned with the subscription pages in the UI design. (History.)
