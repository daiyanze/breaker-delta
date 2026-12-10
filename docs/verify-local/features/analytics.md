# Visit counters and the cookie choice (#155)

**What it is.** Umami, Plausible and Google Analytics, each with an ID and
a switch in the desk's Settings tab ("Visit counters"), all off by default.
Umami and Plausible set no cookies and load on every public page when on.
Google Analytics sets cookies, so when it is on the public site shows the
cookie choice bar at the bottom of the window (Allow, No thanks) and loads
it only after Allow. The answer is kept in the browser for 6 months; the
footer's "Cookie choice" link names it and brings the bar back. With Do
Not Track or Global Privacy Control, Google Analytics never loads and the
bar does not show. The privacy page says which counters run.

**How to reach it.** `bun scripts/verify-local.ts up`, then in a browser
open `/admin?tab=settings`, fill in an ID, tick "On" and save. A made-up ID
of the right form is enough (a UUID for Umami, a domain for Plausible,
`G-` and capitals for Google Analytics); local mode has no network, so the
counters' scripts are asked for and fail, which is what shows they would
load. `bun scripts/verify-local.ts get /` shows the script elements and
the bar's markup.

**Correct looks like:**

- A fresh install: the three switches off, no script of any counter on a
  public page, no bar, no "Cookie choice" link.
- Umami or Plausible on: its `<script>` right after the skip link, with
  `data-website-id` or `data-domain`, and no `data-do-not-track`; no bar.
- Google Analytics on: the bar after the skip link, hidden in the markup;
  in a browser it shows until answered, and nothing from
  `googletagmanager.com` is asked for and no cookie is set before Allow.
- On with an empty ID: the desk refuses with "Fill in the ID before
  switching this on." A malformed ID: the desk says the value was refused
  and nothing is stored.
