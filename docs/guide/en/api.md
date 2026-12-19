---
title: The read API.
summary: The JSON every site serves at /api/v1, its feeds, and the limits on reading them.
updated: 2026-12-19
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
| `/api/v1/board` | The current edition: every wave that is up, tallest first, and the waves formed today |
| `/api/v1/topics/<slug>` | One topic: its echoes, its summaries in every language and its wave's history |

The slug is the last part of a topic page's address: `/topic/<slug>`.

## Shapes

An answer is the read model the pages use, unchanged, so the API and the
site never disagree. The shapes are Zod schemas in the repository, in
[packages/contracts/src/read.ts](https://github.com/daiyanze/breakerdelta/blob/main/packages/contracts/src/read.ts);
the TypeScript types are inferred from them.

The API has no language prefix: a summary comes with every language the
site writes in. Echo headlines are as their sources published them.

A wave on the board, an early signal and a topic carry `event`: the topic
as a radar event, computed by code. `state` is one of `echo`, `resonance`,
`wave`, `ebb` and `closed`; `early` is the early score (0 to 100), `heat`
how loud it is now, `leadHours` the hours from the first sighting to the
first mainstream outlet, `toWaveHours` the hours to becoming a wave, and
`rising` whether a wave is gaining participants fast. It is `null` until
the site's `waveAlgorithm` setting is `radar`. With `radar`, the early
signals are the topics in resonance, highest early score first.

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
- `/openapi.json`: the API's contract, OpenAPI 3.1, made from the same
  schemas the answers pass.
- `/.well-known/ai-catalog.json`: an AI Catalog listing these files, for
  agents.
- `/sitemap.xml` and `/robots.txt`.

Every page names `llms.txt`, the OpenAPI document and the AI Catalog, in
its head and in a `Link` header, so an agent that lands on any page finds
them.

To be told when a wave forms without reading the API, subscribe by email
([Following along](following.md#the-email)).
