---
title: The read API.
summary: The JSON every site serves at /api/v1, its feeds, and the limits on reading them.
updated: 2026-12-13
nav: Read API
group: reference
order: 30
---

## What it serves

Every site serves the data its pages are built from as JSON, at
`/api/v1`. It is read-only: GET and HEAD are answered, any other method
gets a 405. Nothing needs a key.

| Path | What it holds |
| --- | --- |
| `/api/v1/board` | The current edition: every wave that is up, tallest first, the waves formed today, those falling, and the tests due and decided |
| `/api/v1/changes` | The latest changes: waves formed, rising, summaries updated, corrections, withdrawals, verdicts, waves gone flat |
| `/api/v1/topics/<slug>` | One topic: its echoes, its summaries in every language, its wave's history and its test |
| `/api/v1/record` | The track record: every test, its verdict, and the hit rate |

The slug is the last part of a topic page's address: `/topic/<slug>`.

## Shapes

An answer is the read model the pages use, unchanged, so the API and the
site never disagree. The shapes are Zod schemas in the repository, in
[packages/contracts/src/read.ts](https://github.com/daiyanze/breaker-delta/blob/main/packages/contracts/src/read.ts);
the TypeScript types are inferred from them.

The API has no language prefix: a summary comes with every language the
site writes in. Echo headlines are as their sources published them.

## Errors and limits

An error is JSON with one field, `error`:

```json
{
  "error": "not found"
}
```

- **404**: no such path, or no topic with that slug.
- **405**: a method other than GET or HEAD.
- **429**: too many requests. One client may make 60 requests a minute by
  default (setting `apiRateLimit`); the answer's `Retry-After` header says
  how many seconds to wait. On Cloudflare a second limit holds across the
  whole edge.

The API sends no CORS headers, so a page on another site cannot read it
from the browser. Read it from a server, a script or an agent.

## Feeds and other files

- `/feed.xml`: an Atom feed of new waves, one per language (`/zh-hans/feed.xml`,
  `/ja/feed.xml`).
- `/llms.txt`: what the site is and where its parts are, for language
  models.
- `/sitemap.xml` and `/robots.txt`.

To be told when a wave forms without reading the API, subscribe by email
([Following along](following.md#the-email)).
