# Follow the site from a feed reader, a crawler or a model

**What it is.** Four files a program reads (#67): the Atom feed of waves
formed (`/feed.xml`, and `/<lang>/feed.xml` in each other enabled
language), the sitemap (`/sitemap.xml`), the robots rules (`/robots.txt`)
and a description for language models (`/llms.txt`). Every page's head
links the feed in its language.

**How to reach it.** Ask for the address. None of them is sent to another
language by the browser's `Accept-Language`; the sitemap, robots and
llms.txt exist only at the root (`/zh/robots.txt` is 404).

**Correct looks like:**

- `/feed.xml`: `200 application/atom+xml`, one `<entry>` per wave formed
  (newest 100 at most), each linking to its topic's page in the feed's
  language.
- `/sitemap.xml`: `200 application/xml`, every section, every topic up now
  and every source group, once in each enabled language; no search page.
- `/robots.txt`: `200 text/plain`, allows the site, disallows search in each
  language, names the sitemap.
- `/llms.txt`: `200 text/markdown`, the site's name, what it does, and links
  to its sections, the feed and the sitemap.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /feed.xml
bun scripts/verify-local.ts get /zh/feed.xml
bun scripts/verify-local.ts get /sitemap.xml
bun scripts/verify-local.ts get /robots.txt
bun scripts/verify-local.ts get /llms.txt
bun scripts/verify-local.ts down
```

**Edges.** With no query layer (the placeholder site) the four files are
404. Pages carry `noindex` unless they are served at the `canonicalOrigin`
setting's origin (#647), so local mode's pages always do; robots allows
crawling so a crawler can read it.
