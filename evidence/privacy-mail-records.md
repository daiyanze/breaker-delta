# Evidence: privacy-mail-records

**pass** · 2 of 2 checks pass · head e4919e08 · plan 73131b5 · lock 418443ba9a14
2026-12-06T10:46:46.463Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限 (the sprint scope and the grant to open and merge PRs; only #150's open item is this sprint, and the grant is not a property of the product)
- not covered: this issue stays open for the owner's legal review before launch (a person's review, not something the page shows)
- not verified: the per-subscriber bounce count and the delivery record for each email sent (checks 1 and 2 match concept words in each language in the "What we keep" list items; they cannot judge whether the sentence is accurate or reads well, which the owner's legal review decides)
- not verified: the privacy page with visit counters switched on (#155) shows a different "What we keep" list; the checks read the default page only, where counters are off

## Request

> # Request: privacy-mail-records
> 
> The owner, word for word:
> 
> > issues 141 148 149 150 156 157，这个几个 UI issue 如果还没完成，请直接开工。你有 开 PR 和 合并 PR 的权限
> 
> This sprint is the part of issue #150 that is not done. Issue #150, "[UI-47] Text page template, privacy policy and terms", its open item, from its comment of 2026-12-05, word for word:
> 
> > PR #367 merged the template and both pages; this issue stays open for the owner's legal review before launch. Before that review, fix one gap the independent review found (https://github.com/daiyanze/breaker-delta/pull/367#issuecomment-7435470894): the privacy page's "What we keep" list leaves out the per-subscriber bounce count and the delivery record for each email sent (`packages/private-db/src/schema.ts` lines 61 and 103).
> 
> The issue's acceptance criterion that applies: "All three languages exist."

## Project tests: pass

`bun test`

## Passed

### 1-bounce-count.mjs: pass

Before, at the lock (1):
```
FAIL: /privacy: no item of "What we keep" (3 items) says that a count of bounced emails is kept
```
Now (0):
```
The "What we keep" list names the per-subscriber bounce count in all three languages (/privacy, /zh/privacy, /ja/privacy)
```

### 2-delivery-record.mjs: pass

Before, at the lock (1):
```
FAIL: /privacy: no item of "What we keep" (3 items) says that a record of each email sent is kept
```
Now (0):
```
The "What we keep" list names the delivery record for each email sent in all three languages (/privacy, /zh/privacy, /ja/privacy)
```
