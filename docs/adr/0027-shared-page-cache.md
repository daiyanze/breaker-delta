# 0027 A shared page cache in front of the site on Cloudflare

Date: 2026-12-11. Status: proposed (agent); the owner accepts it by merging.
Extends the page cache of #70 (`apps/web/src/core/cache.ts`) on Cloudflare
only. Local mode is unchanged.

## Goal

Most visits to a site with little traffic are cold. After #542 and Smart
Placement (#541), production measured on 2026-12-11 from Tokyo (#545):

| Page | Cold | Second visit |
| --- | --- | --- |
| `/` | 0.63 to 0.86 s | 0.07 to 0.08 s |
| a topic | 0.56 to 0.60 s | 0.09 to 0.10 s |
| `/changes` | 0.32 to 0.34 s | 0.07 s |
| `/echoes` | 0.34 to 0.43 s | 0.08 to 0.09 s |

The second visit is served by the page cache of #70, which lives in one
isolate's memory for `siteCacheSeconds` (60 at most), so another isolate,
or the same one a minute later, renders again. The goal is that most
visits get the second-visit time.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| A cache shared beyond one isolate, purged by the pipeline | owner, 2026-12-11 (#545: "加 Cache API") |
| Workers Cache, not the Cache API (`caches.default`) | owner, 2026-12-11 (#545: "按 Workers Cache 做"), on the agent's comparison (section 2) |
| Everything else below, including `siteSharedCacheSeconds` and its default | agent's proposal, not reviewed |

## Decision

1. **Workers Cache on a named entrypoint.** `bd-web` gets a second
   entrypoint, `PagesEntrypoint` (`apps/web/src/cloudflare/worker.ts`), with
   Workers Cache switched on for it alone (`exports` in
   `apps/web/wrangler.jsonc`). The default entrypoint stays uncached. Workers
   Cache sits in front of the entrypoint: on a hit the stored page is
   returned and no code runs. It is tiered (a lower tier near the reader,
   an upper tier shared across Cloudflare) and collapses concurrent misses.

2. **Why not the Cache API.** `caches.default` is per data center and
   `cache.delete` reaches only the data center it runs in, so the pipeline
   could not drop a page everywhere; pages could then be kept no longer than
   the 60 seconds the memory cache already keeps them. Purging it
   everywhere takes the zone purge API, a token and a zone, which
   `workers.dev` does not have. Workers Cache purges by tag from the Worker
   itself, globally, with no token, on `workers.dev` and custom domains
   alike, and the site already tags every page (`board`, `topic-<id>`, #70).

3. **The public side decides, the cached side renders.** The default
   entrypoint runs as today up to the point where it would read the memory
   cache: it reads `siteMeta`, serves the desk, the API, the cards, the
   feeds and the forms itself, and makes the arrival language redirect from
   the reader's `Accept-Language`. A page request left after that (a GET
   with no query string) is sent to `PagesEntrypoint` over `ctx.exports`
   (compatibility flag `enable_ctx_exports`) as a new request with the same
   URL and no header of the reader's but `Sec-Fetch-Site: same-origin`: no
   cookie, no language. So a cached page depends on its URL alone, and no
   reader's cookie can reach the cache. The site's origin is passed as the
   `origin` prop, which is part of the cache key: a page links to its own
   origin (`og:url`, hreflang), so `workers.dev` and the custom domain keep
   their own copies.

4. **What is kept, and for how long.** `PagesEntrypoint` answers a 200 page
   with `Cache-Control: public, max-age=<siteSharedCacheSeconds>`, and
   anything else (a missing page, a failed page) with `no-store`. The public
   side drops that `Cache-Control` before the page leaves, so browsers keep
   nothing, as today. `siteSharedCacheSeconds` (default 3600, 0 to 86400)
   only bounds a page a purge missed; 0 turns the shared cache off. Cached
   pages are not shared across Worker versions, so a deploy starts empty.
   `PagesEntrypoint` reads no memory cache: a page an isolate kept after a
   purge would go back into the shared cache.

5. **Purges.** The pipeline's `SiteCache` port (`SiteCacheEntrypoint`)
   empties the isolate's memory cache as before and calls
   `PagesEntrypoint.purge`, which purges the tags `board` and
   `topic-<id>` from its own cache (a Workers Cache purge reaches only the
   entrypoint that calls it). Every page is tagged `board`. Purges come after
   compute and after commit (publish steps), after a summary is withdrawn
   or corrected, after topics are deleted, after a mail delivery change, and
   now after every other desk write a page can show (`PAGE_WRITES` in
   `apps/pipeline/src/core/desk.ts`: settings, source groups, topic
   corrections, verdict rulings, setup's choices), whatever the write
   answered. A purge that fails is logged by kind and dropped; the pages
   then age out.

6. **Failure.** If the loopback fails, the public side renders the page
   itself, through the memory cache, as before.

## Consequences

- Each cached page costs two Worker requests on a miss and on a hit (the
  public one and the loopback one); with caching on, service-binding calls
  into `bd-web` are billed as requests too. Workers Paid includes 10 million
  requests a month.
- A settings row changed by hand in the database is seen after at most
  `siteSharedCacheSeconds`, not on the next request: purge by changing a
  setting on the desk, or wait.
- A page rendered from data read just before a purge, and stored just
  after it, can stay until the next purge or `siteSharedCacheSeconds`.
- The subscribe form's time check (`subscribeMinFillSeconds`) reads the
  render time from the page (`since`); a page served from the cache was
  rendered earlier, so the check lets more posts through. The trap field
  still works. A follow-up can set `since` in the form's island.
- The public side still reads `siteMeta` before it forwards (a few
  statements, near the database under Smart Placement), so a hit is about
  today's second-visit time, not an edge-only answer.
- Workers Cache does not run under `wrangler dev` or in Bun tests: the tests
  stand in for `ctx.exports` and `ctx.cache`. Check a deploy with
  `cf-cache-status: HIT` on a second request.
