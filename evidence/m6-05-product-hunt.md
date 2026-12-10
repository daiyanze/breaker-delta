# Evidence: m6-05-product-hunt

**pass** · 3 of 3 checks pass · head 336fbba7 · plan 6177c7b · lock d8c0c039b5fe
2026-12-06T10:13:45.259Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Tagline, description, screenshots or a short clip, first comment. (Check 1 proves the tagline, description and first comment exist within Product Hunt's limits with no placeholder; check 2 proves at least two 1270x760 PNG screenshots that match a fresh render of the local site; check 3 proves every link and path the text names exists. Whether the words sell the product well is judged by the owner. A short clip is not checked: the checks require screenshots, so a clip alone does not pass.)
- not verified: Assets are complete and approved by the owner. (Complete: checks 1 to 3. Approved: the owner's approval is the review of the PR; no check can see it offline.)
- not covered: Depends on M3-11. (Ordering of work.)
- not verified: Relabelled `owner:agent-ok`: the agent drafts the tagline, description, first comment and screenshots or clip from the local site, in one PR. (Check 2 proves the screenshots come from this checkout's local site over the fixtures, so they carry no fetched article text; that the text holds no fetched article text (invariant 6) is not checked, since the checks may not read fetched content to compare; that all lands in one PR is not checked.)
- not covered: The owner's approval is the review of that PR. (An owner's approval is given in the PR review; no check can see it.)

## Request

> [M6-05] Product Hunt assets
> 
> ## Summary
> Tagline, description, screenshots or a short clip, first comment.
> 
> ## Acceptance criteria
> - [ ] Assets are complete and approved by the owner.
> 
> ## Depends on
> M3-11
> 
> ## Updated 2026-12-06
> Relabelled `owner:agent-ok`: the agent drafts the tagline, description, first comment and screenshots or clip from the local site, in one PR. The owner's approval is the review of that PR.

## Project tests: pass

`bun test`

## Passed

### 1-text-within-limits.mjs: pass

Before, at the lock (1):
```
FAIL: docs/launch/product-hunt.md does not exist
```
Now (0):
```
PASS: docs/launch/product-hunt.md has a tagline, description and first comment within Product Hunt's limits, with no placeholder (tagline 57 chars, description 260 chars, first comment 1034 chars)
```

### 2-gallery-shows-the-site.mjs: pass

Before, at the lock (1):
```
FAIL: docs/launch/ holds 0 PNG screenshot(s), wants at least 2
```
Now (0):
```
PASS: 4 gallery PNGs, each 1270x760, each found in a fresh render of the local fixture site: 1-front-page.png = / light at y=0 (78% of tiles); 3-track-record.png = /record light at y=0 (89% of tiles); 2-topic-page.png = /topic/chipmaker-board-founder-ceo light at y=0 (87% of tiles); 4-front-page-dark.png = / dark at y=0 (78% of tiles)
```
![gallery-1-front-page.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-1-front-page.png)
![gallery-1-front-page.render.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-1-front-page.render.png)
![gallery-2-topic-page.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-2-topic-page.png)
![gallery-2-topic-page.render.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-2-topic-page.render.png)
![gallery-3-track-record.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-3-track-record.png)
![gallery-3-track-record.render.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-3-track-record.render.png)
![gallery-4-front-page-dark.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-4-front-page-dark.png)
![gallery-4-front-page-dark.render.png](m6-05-product-hunt/2-gallery-shows-the-site.mjs/gallery-4-front-page-dark.render.png)

### 3-text-names-only-what-exists.mjs: pass

Before, at the lock (1):
```
FAIL: docs/launch/product-hunt.md does not exist
```
Now (0):
```
PASS: everything docs/launch/product-hunt.md names exists: 2 site path(s) answer 200 locally, 4 file(s) exist (every gallery PNG used), 1 URL(s) point into this repository or a host it names
```
