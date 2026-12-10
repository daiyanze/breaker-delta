# 0022 How a share card crosses the binding, and what draws it

Date: 2026-12-02. Status: accepted (owner, 2026-12-02).
Builds on 0009, 0010, 0017, 0018 and 0020 (sections 5 and 8). Issue #129.

## Goal

ADR 0009 and 0010 let `apps/web` ask `apps/pipeline` to draw and store a
card. They do not say what crosses the binding, who reads storage, how a
stored card is known to be old, or what draws it. #129 says the widened
binding needs a record. Topic cards only; the site's own cards are #154.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Drawn on first request, stored under `og/`, redrawn when older than the latest scan; one file per topic, language and orientation; `apps/web` read-only | owner, ADR 0009 |
| The binding carries "draw and store one card" | owner, ADR 0010 |
| satori 0.32.0 ("使用 0.32.0 先。按照设计好的来，不做多余修改": 0.32.0 for now, as designed, no extra changes) | owner, 2026-12-01 |
| The Chinese fonts do not live in blob storage (asked; "no") | owner, 2026-12-01 |
| `@resvg/resvg-wasm`, 2.6.2 | agent's proposal, from the spike's answer (#274); accepted by the owner, 2026-12-02 |
| The fonts are in the bundle | this run's reading of that "no" (agent's); accepted by the owner, 2026-12-02 |
| A missing character gets no special handling: a gap | this run's reading of "no extra changes" (agent's); accepted by the owner, 2026-12-02 |
| ADR 0020 is not amended | this run's reading of "no extra changes" (agent's) |
| Which characters the fonts hold, and `uqr` for the QR code | agent's proposal |
| Everything under "Decision" that no row above names | agent's proposal |
| A `canonicalOrigin` setting exists | owner, 2026-12-02 (answer 2 below) |
| Its values in the amendment of 2026-12-10 under "Two origins share one file": empty by default, used for the QR code and `og:image` only, http or https origins only | agent's proposal (#338), not reviewed |

## Shapes considered

**A. The pipeline gets a key and reads the card's data itself.**

```ts
interface ShareCards {
  card(key: { slug: string; lang: string; orientation: CardOrientation }): Promise<Uint8Array | null>;
}
```

Nothing but a key crosses. But the query layer is in `apps/web/src/queries`,
which the pipeline may not import, so it would hold a second copy of
`shareCard`, the topic's lookup, its rank and its headline. A site that
reads fixtures would have cards of another database. The page's address,
its language prefix and the site's host are the site's, so a URL crosses
anyway.

**B. The site reads the data and passes it (chosen).**

```ts
interface ShareCards {
  card(request: {
    orientation: CardOrientation;
    url: string;       // the topic's page: what the QR code says
    siteName: string;
    data: unknown;     // ShareCardData, parsed again by the pipeline
  }): Promise<Uint8Array>;
}
```

One query layer, so a card and its page agree, with fixtures as with the
database. An unknown topic, or one merged into another, ends at the site
(`ReadQueries.shareCard` is null) and never reaches storage. Its price: the
pipeline draws what the site hands it. The site is the pipeline's own
Worker, nothing else can call the entrypoint, and the pipeline checks every
field.

## Decision

- `ShareCards` is a port in `@bd/ports`. Local mode: the launcher builds it
  over the same blobs directory and passes it to the site, in process. On
  Cloudflare: RPC from bd-web's `CARDS` binding to `ShareCardsEntrypoint`, a
  named entrypoint of bd-pipeline, as `SiteCacheEntrypoint` is the other way
  round. A named entrypoint has no public URL. Both run
  `apps/pipeline/src/cards`, with no setting.
- **The pipeline reads storage, not the site.** ADR 0009 says the site asks
  "on a miss". An R2 binding cannot be read-only, so the site binds none and
  asks every time; the pipeline looks in storage first. This differs from
  0009's wording and keeps its rule.
- **The file says what it was drawn from.** A text chunk in the PNG holds
  the run's slot and a hash of everything on the card. A request whose stamp
  differs is drawn again and replaces the file: a new scan changes the slot,
  a withdrawn headline or another host changes the hash. The card and its
  stamp are one file, so a half-finished pair cannot exist, and two first
  requests at once each replace the file whole.
- The pipeline parses the data with `ShareCardDataSchema`, refuses all but a
  topic's, and checks that the URL is http or https and is that topic's page
  in that language, with no password, query or fragment.
- Text is only text. It reaches satori as a string and comes back as paths;
  a card's tree has no image, and no font or image is ever fetched.
- The words on a card (edition, counts, kicker) are a table beside the
  drawing, as ADR 0020 section 6 says of emails.
- A site with no binding (a preview) has no cards: 404, no `og:image`, no
  Save image.

## Fonts

Static TTF in `apps/pipeline/fonts`, 1.50 MB gzip, made by
`scripts/build-card-fonts.ts`. With them bd-pipeline is 2,854 KiB gzip in a
dry run (2.92 MB). CI fails at 3,000,000 bytes (`scripts/cloudflare-smoke.ts`).
That budget was set from a 3 MB compressed limit on the free plan, which
Cloudflare's documentation no longer has: read on 2026-12-02, it gives 64 MiB
uncompressed on both plans and no compressed limit
(developers.cloudflare.com/workers/platform/limits). The check and the fonts
are unchanged until the owner decides (below).

| Text | Characters |
| --- | --- |
| Latin | the site's own Fraunces files, weight 900, at two optical sizes |
| Chinese | GB 2312 level 1 (3,755) but 毖谰耪锨, which the package lacks; CJK punctuation; full-width forms |
| Japanese | kana; the 2,136 jōyō kanji and 々. Those drawn alike in both languages are in the Chinese file only |
| Fixed words and digits | only themselves |

A character in none of these is drawn blank. They lack: GB 2312 level 2 and
everything rarer, such as 圳, 昇, 麒 and 麟; traditional forms that are not
Japanese ones; kanji outside jōyō, such as 鴻; Korean, Cyrillic, Greek,
Arabic, Hebrew, Thai and other scripts; the Vietnamese letters Latin-extended
does not have ("Việt Nam" is drawn "Vi t Nam"); emoji and most symbols.

## What satori 0.32 does that the code works around

It never returns when a word may break and one character is wider than the
line: one letter under `text-wrap: balance`, or a letter with a hundred
combining marks. Source headlines can hold both. Words may break only where
one is too wide, never together with `balance`; a character of more than
four code points becomes a space. `apps/pipeline/test/cards.test.ts` lays
such texts out in a process of its own.

## Consequences

- bd-web binds bd-pipeline and bd-pipeline binds bd-web. `wrangler deploy`
  refuses a binding to a Worker, or a named entrypoint, that is not
  deployed. The deploy job already deploys the pipeline first, and its
  binding (`SiteCacheEntrypoint`) is in the bd-web that is live, so nothing
  in `deploy.yml` changes. From an empty account neither can go first with
  its binding: one has to be deployed once without it.
- A draw takes a median of about 0.1 s in local runs, most of it the PNG. A
  headline of about 800 characters takes up to 0.56 s (the review's
  measurement on PR #336), because the size, then the cut, is searched by
  laying out again. The Workers free plan's documented limit is 10 ms of CPU per request, so a draw would
  fail there. Not run on Cloudflare.
- **Two origins share one file.** The QR code holds the request's origin, so
  the origin is in the stamp, and there is one file per topic, language and
  orientation. Two origins for one site (http beside https, `workers.dev`
  beside a domain) overwrite each other's card at every request: each one is
  a draw and an R2 write, and a visitor can cause it on purpose. The review
  of PR #336 measured it on the local site: 0.104 to 0.107 s for every
  request with two alternating `Host` headers, against 0.001 s for a stored
  read. Not changed here (#338).

  Amended 2026-12-10 (#338): the `canonicalOrigin` setting, empty by
  default. When it is set, the site puts it, not the request's origin, in
  the card request's URL (so in the QR code and the stamp) and in each
  page's `og:image`; two origins then make the same request, which the
  pipeline draws once and reads from storage after. When it is empty,
  nothing changes. The owner sets it to the site's public origin.

## The owner's answers, 2026-12-02

1. The account is on the free plan. Its documented limit, read again on
   2026-12-02, is 10 ms of CPU per HTTP request. So a first draw is expected
   to fail on Cloudflare until the plan or the way a card is drawn changes.
   Local mode is not affected. Not run on Cloudflare.
2. A setting for the site's canonical origin, in an issue of its own: agreed
   (#338). Built by #338: see the amendment under "Two origins share one
   file".
3. resvg-wasm 2.6.2 beside satori 0.32.0: accepted.
4. The fonts in the bundle, with a gap for a missing character: accepted.
5. This record: accepted.

Open: what to do about drawing on the free plan (1), and whether the fonts
grow and the 3,000,000-byte check goes, now that the limit it guarded is gone.
Question 4 was answered before that was known.
