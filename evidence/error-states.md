# Evidence: error-states

**pass** · 9 of 9 checks pass · head df57b25e · plan b5d4f3f · lock f6b8e488f158
2026-12-05T07:26:47.018Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Every error message says what happened and what to do; the wording comes from the table on board 20. (Check 1 holds board 20's "This page did not load." message, its advice and "Try again" word for word. Board 20 has no wording for a single section that failed, so check 7 only sees that new explanatory words replace the section; whether they say what happened and what to do is not judged. Board 20's other rows, "The 14:00 scan did not finish.", "No summary yet." with its board-20 text, and "Silent, 5 scans missed", are not checked: the read contracts have no failed-scan field, and the summary and source rows belong to boards 51 and 15 already built.)
- not verified: 404: a lifebuoy illustration and two ways out (front page, search). (Check 9 proves one named illustration, not reused from the first run, and the two working ways out; that the drawing is a lifebuoy is for a person, from the picture `not-found-lifebuoy.png`.)
- not verified: Matches the boards at desktop and phone widths. (Check 4 measures the arrangement and the type sizes; likeness to the boards is for a person, from the pictures it saves.)
- not verified: Take colour, type size and spacing from the design system's tokens; do not hard-code values. (Checks 4 and 5 compare colours and type sizes with `design/system/tokens.json`; spacing is not measured; `bun run check` (`check-ui`) is what forbids literal values.)
- not covered: Components: `design/system/components/EmptyState/`.
- not covered: Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
- not covered: Where a board and the design system's written description disagree, follow the design system and note it here.
- not covered: The boards were never rendered and checked.
- not covered: Data on the boards is sample data. Read `design/README.md` first.
- not covered: #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> ## Summary
> What readers see when something fails.
> 
> ## What to build
> Partial failure: only the section whose data is missing is replaced by an explanation; the rest renders. Whole-page failure: keep the masthead, one paragraph and a retry button. 404: a lifebuoy illustration and two ways out (front page, search).
> 
> ## Design
> - Boards: 20, 21. Files in [`design/boards/`](https://github.com/daiyanze/breaker-delta/tree/develop/design/boards): `Errors2.dc.html`, `NotFound2.dc.html`. The index is in [`design/README.md`](https://github.com/daiyanze/breaker-delta/tree/develop/design/README.md).
> - Components: `design/system/components/EmptyState/`.
> - Live copies, owner only: [canvas](https://claude.ai/artifact/JgaVWBaLnLKMfiibiMgrgB), [design system](https://claude.ai/artifact/JQu8jRY2BDFFYU5F1zLfXf).
> - Take colour, type size and spacing from the design system's tokens; do not hard-code values.
> - The boards were never rendered and checked. Where a board and the design system's written description disagree, follow the design system and note it here. Data on the boards is sample data. Read `design/README.md` first.
> 
> ## Acceptance criteria
> - [ ] Every error message says what happened and what to do; the wording comes from the table on board 20.
> - [ ] An unknown URL returns status 404.
> - [ ] Board 20 itself is not built as a page.
> - [ ] Matches the boards at desktop and phone widths.
> - [ ] Correct in light and dark themes.
> - [ ] No horizontal scrollbar.
> 
> ## Depends on
> - UI-07 (#110)
> - UI-34 (#137)
> - #162 for its data: build against the read contracts and fixtures. It does not need the pipeline or the database.
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken

## Project tests: pass

`bun run check`

## Passed

### 1-messages.sh: pass

Before, at the lock (1):
```
FAIL: /?fail=edition: no page content, the reader sees only "unhandled: read failed: edition"
```
Now (0):
```
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: topic
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at topicPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/topic.tsx:252:36)
      at fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

/sources did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: sources
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at sourcesPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/sources.tsx:162:34)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```

### 2-unknown-404.sh: pass

Before, at the lock (1):
```
FAIL: /no-such-page: 404 is "text/plain;charset=utf-8", not an HTML page
```
Now (0):
```
PASS: 7 unknown URLs answer 404 with the HTML not-found page (front page and search in it); without a query layer too
```

### 3-no-reference-page.sh: pass

Before, at the lock (1):
```
FAIL: /?fail=edition: the failure message is not shown in place
```
Now (0):
```
PASS: no reference-sheet route (7 addresses 404), none of 117 linked pages shows the sheet, and the message appears in place on a failed page
/ did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: edition
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:353:37)
      at fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```

### 4-desktop-phone.sh: pass

Before, at the lock (1):
```
FAIL: desktop: the not-found page has no content
```
Now (0):
```
at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:367:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

the front page's newsstand did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: editionList
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at editionList (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:75:26)
      at lastRuns (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:52:32)
      at newsstand (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:126:22)
      at section (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:343:18)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:391:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```
![did-not-load-front.desktop.png](error-states/4-desktop-phone.sh/did-not-load-front.desktop.png)
![did-not-load-front.phone.png](error-states/4-desktop-phone.sh/did-not-load-front.phone.png)
![did-not-load-sources.desktop.png](error-states/4-desktop-phone.sh/did-not-load-sources.desktop.png)
![did-not-load-sources.phone.png](error-states/4-desktop-phone.sh/did-not-load-sources.phone.png)
![did-not-load-topic-chipmaker-board-founder-ceo.desktop.png](error-states/4-desktop-phone.sh/did-not-load-topic-chipmaker-board-founder-ceo.desktop.png)
![did-not-load-topic-chipmaker-board-founder-ceo.phone.png](error-states/4-desktop-phone.sh/did-not-load-topic-chipmaker-board-founder-ceo.phone.png)
![not-found.desktop.png](error-states/4-desktop-phone.sh/not-found.desktop.png)
![not-found.phone.png](error-states/4-desktop-phone.sh/not-found.phone.png)
![partial-echoes.desktop.png](error-states/4-desktop-phone.sh/partial-echoes.desktop.png)
![partial-echoes.phone.png](error-states/4-desktop-phone.sh/partial-echoes.phone.png)
![partial-editionList.desktop.png](error-states/4-desktop-phone.sh/partial-editionList.desktop.png)
![partial-editionList.phone.png](error-states/4-desktop-phone.sh/partial-editionList.phone.png)

### 5-themes.sh: pass

Before, at the lock (1):
```
FAIL: light /no-such-page: no page content
```
Now (0):
```
at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:367:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

the front page's newsstand did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: editionList
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at editionList (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:75:26)
      at lastRuns (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:52:32)
      at newsstand (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:126:22)
      at section (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:343:18)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:391:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```
![did-not-load.dark.png](error-states/5-themes.sh/did-not-load.dark.png)
![did-not-load.light.png](error-states/5-themes.sh/did-not-load.light.png)
![not-found.dark.png](error-states/5-themes.sh/not-found.dark.png)
![not-found.light.png](error-states/5-themes.sh/not-found.light.png)
![partial-echoes.dark.png](error-states/5-themes.sh/partial-echoes.dark.png)
![partial-echoes.light.png](error-states/5-themes.sh/partial-echoes.light.png)
![partial-editionList.dark.png](error-states/5-themes.sh/partial-editionList.dark.png)
![partial-editionList.light.png](error-states/5-themes.sh/partial-editionList.light.png)

### 6-no-sideways-scroll.sh: pass

Before, at the lock (1):
```
FAIL: /no-such-page: not an error page, no content (status 404)
```
Now (0):
```
at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:367:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

the front page's newsstand did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: editionList
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at editionList (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:75:26)
      at lastRuns (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:52:32)
      at newsstand (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:126:22)
      at section (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:343:18)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:391:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```

### 7-partial-failure.sh: pass

Before, at the lock (1):
```
FAIL: /?fail=echoes: status 500, the page did not render
```
Now (0):
```
at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:367:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

the front page's newsstand did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: editionList
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at editionList (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:75:26)
      at lastRuns (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:52:32)
      at newsstand (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/newsstand.tsx:126:22)
      at section (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:343:18)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:391:15)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```

### 8-whole-page-failure.sh: pass

Before, at the lock (1):
```
FAIL: /?fail=edition: 0 content areas, the page did not render
```
Now (0):
```
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: edition
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:353:37)
      at fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)

/ did not load 24 | /** The fixture set's queries, with the named ones rejecting as a broken read would. */
25 | export function queries(set: string, failing: readonly string[] = []): Queries {
26 |   const base = createFixtureReadQueries(set) as Queries;
27 |   const out: Queries = { ...base };
28 |   for (const name of failing) {
29 |     out[name] = () => Promise.reject(new Error(`read failed: ${name}`));
                                              ^
error: read failed: edition
      at <anonymous> (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:29:42)
      at frontPage (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/pages/front.tsx:353:37)
      at fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/apps/web/src/core/site.ts:106:41)
      at async fetch (/private/tmp/claude-501/s/292216290613/scratchpad/wt-350/acceptance/error-states/harness.ts:50:50)
```

### 9-not-found-page.sh: pass

Before, at the lock (1):
```
FAIL: /no-such-page: no page content, just "not found"
```
Now (0):
```
PASS: the 404 page (en, zh) shows one named illustration and exactly two working ways out, front page and search; 2 pictures saved
```
![not-found-lifebuoy.png](error-states/9-not-found-page.sh/not-found-lifebuoy.png)
![not-found-lifebuoy.zh.png](error-states/9-not-found-page.sh/not-found-lifebuoy.zh.png)
