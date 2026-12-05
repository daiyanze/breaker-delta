# Coverage

Check: `1-preview-runs-smoke.sh` (via `smoke.ts`). It reads
`.github/workflows/preview.yml`, finds the step of the preview job that gets
the preview's web URL, and runs that step for real against the local site
(busy fixtures): headless Chromium must load at least two pages, and the
step must pass on a working site and fail when every page answers 500.
Sentences of the request that no check proves:

- not verified: Every PR preview runs the smoke tests automatically. (The check runs the workflow step locally, with the web URL pointed at the local site, secrets empty and `gh` stubbed. It does not run GitHub Actions, a real Cloudflare preview, or Cloudflare Access: whether the step gets past Access with the preview's credentials is not exercised. Steps that call wrangler are not run.)
- not verified: Walk the key pages with Playwright. (The check sees headless Chromium load at least two distinct pages as documents, each answering 200. Which pages count as "key" is not named by the request, so no particular page is required.)
- not covered: Depends on M3-05, M0-10, M1-25
- not covered: Acceptance criteria met
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken
- not covered: Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
