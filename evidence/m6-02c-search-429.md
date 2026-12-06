# Evidence: m6-02c-search-429

**pass** · 2 of 2 checks pass · head 2bf3a76b · plan 83b89e4 · lock 45d787e6da51
2026-12-06T09:38:38.021Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: A reader in a browser should get a short page in their language, with the same status and `Retry-After`, built from the Tide Paper components. (Check 1 sees the 429, Retry-After, `<html lang>`, the visible text's script, and the same Tide Paper stylesheets and body font as the site's search page, in Chromium on the local adapter. That the page is "short" and uses Tide Paper components rather than only the stylesheet is judged by sight from the pictures in `$ONUS_PICTURES`.)
- not verified: A 429 from `/search` is an HTML page in the request's language (en, ja, zh), with `Retry-After`. (Checked on the local adapter's in-process limit only. A 429 from the Cloudflare rate-limiting binding (`edge`) on the deployed Worker is not exercised.)
- not verified: `/api/v1` keeps its JSON 429. (Check 2 reads the local adapter's in-process limit on `/api/v1/board` only; it also requires `/search`'s 429 on the same site to be HTML, so it cannot pass before the work.)

## Request

> [M6-02c] A rate-limited /search answers with a page in the reader's language
> 
> Found by the review of #417. Past its limit, `/search` answers with the API's English JSON (`429 {"error":"rate limit exceeded"}`). A reader in a browser should get a short page in their language, with the same status and `Retry-After`, built from the Tide Paper components.
> 
> ## Acceptance criteria
> - [ ] A 429 from `/search` is an HTML page in the request's language (en, ja, zh), with `Retry-After`.
> - [ ] `/api/v1` keeps its JSON 429.
> 
> ## Depends on
> #410

## Project tests: pass

`bun test`

## Passed

### 1-search-429-page.mjs: pass

Before, at the lock (1):
```
FAIL: en: the 429 is application/json;charset=utf-8, not an HTML page: {"error":"rate limit exceeded"}
```
Now (0):
```
PASS: a rate-limited /search is a 429 HTML page with Retry-After, in the request's language and the site's stylesheets: en (retry-after 25), ja-prefix (retry-after 24), zh-prefix (retry-after 24), ja-accept-language (retry-after 24), zh-accept-language (retry-after 23)
```
![search-429-en.png](m6-02c-search-429/1-search-429-page.mjs/search-429-en.png)
![search-429-ja-accept-language.png](m6-02c-search-429/1-search-429-page.mjs/search-429-ja-accept-language.png)
![search-429-ja-prefix.png](m6-02c-search-429/1-search-429-page.mjs/search-429-ja-prefix.png)
![search-429-zh-accept-language.png](m6-02c-search-429/1-search-429-page.mjs/search-429-zh-accept-language.png)
![search-429-zh-prefix.png](m6-02c-search-429/1-search-429-page.mjs/search-429-zh-prefix.png)

### 2-api-keeps-json.mjs: pass

Before, at the lock (1):
```
FAIL: the API keeps JSON, but /search's 429 is still application/json;charset=utf-8 too, not an HTML page
```
Now (0):
```
PASS: /api/v1's 429 stays JSON {"error":...} with Retry-After 23 for a browser request, while /search's 429 on the same site is HTML
```
