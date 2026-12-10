# Read the public API

**What it is.** `/api/v1` (#68) serves four read models (#162) as JSON,
exactly as the query layer returns them: the board (the latest edition),
the changes, a topic, and the track record. It only reads: GET and HEAD
are answered, any other method is a 405 with `Allow: GET, HEAD`. Each
client may make `apiRateLimit` requests a minute (a setting, default 60,
read through `SiteMeta`; `docs/settings.md`), counted in fixed windows by `CF-Connecting-IP` on Cloudflare and as one client
locally; past it every `/api/v1` request is a 429 with `Retry-After` until
the window ends. The pages are not limited.

**How to reach it.** "Get the JSON" on a topic's page links to
`/api/v1/topics/<slug>`. The others are typed: `/api/v1/board`,
`/api/v1/changes`, `/api/v1/record`. The read models hold every language,
so there is no language prefix.

**Correct looks like:**

- `get /api/v1/board` on `busy`: 200 `application/json`, starting
  `{"slot":"20261119T0500","startsAt":"2026-11-19T14:00:00+09:00","label":"14:00","seaState":"choppy"`.
- `get /api/v1/changes`: 200, starting `{"runs":[{"slot":"20261119T0500"`.
- `get /api/v1/topics/chipmaker-board-founder-ceo`: 200, starting
  `{"kind":"topic","topic":{"id":"t-chipmaker-board-founder-ceo"`.
- `get /api/v1/record`: 200, starting `{"score":{"rate":0.5,"confirmed":4`.
- `get /api/v1/topics/nope`, `get /api/v1/nope`: 404 `{"error":"not found"}`.
  `get "/api/v1/board?set=fresh"`: 404, since there is no edition yet.
- `curl -X POST <siteUrl>/api/v1/changes`: 405. More than 60 requests to
  `/api/v1` within one minute (the fixture sets' `apiRateLimit`): the rest of that minute answers 429 with
  `retry-after` in seconds; `/changes` still answers 200.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /api/v1/board
bun scripts/verify-local.ts get /api/v1/changes
bun scripts/verify-local.ts get /api/v1/topics/chipmaker-board-founder-ceo
bun scripts/verify-local.ts get /api/v1/record
bun scripts/verify-local.ts get /api/v1/topics/nope
# the harness only GETs: the write and the rate limit go to the site's URL `up` printed
curl -s -o /dev/null -w "%{http_code}\n" -X POST <siteUrl>/api/v1/changes
for i in $(seq 1 70); do curl -s -o /dev/null -w "%{http_code}\n" <siteUrl>/api/v1/record; done | sort | uniq -c
bun scripts/verify-local.ts down
```

**Edges.** The count is in memory: on Cloudflare each Worker isolate keeps
its own, so the limit holds per isolate, not across the edge. Windows are
aligned to the clock's minute, so a loop that crosses a minute gets a fresh
budget part way through. The database query layer is not wired into the
site yet (#57); the API reads what the site reads.
