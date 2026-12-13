# 0032 Simplified and Traditional Chinese

Date: 2026-12-13. Status: proposed (agent); the owner accepts it by
merging.
Changes the language list of 0020 (section 6) and the URL shape of the
language prefixes (#107). Touches invariants 4 and 5 only by adding
rows, and the private database by adding one column.

## Goal

Every place that is in Chinese today (the site, the desk, the landing page,
the docs site, the emails, share cards and the summaries) is offered in
both Simplified and Traditional Chinese, as two languages a reader picks
from the language menu.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Split Chinese into Simplified and Traditional, everywhere Chinese is offered | owner, 2026-12-13 |
| Traditional uses Taiwan wording (OpenCC `s2twp`), not Hong Kong (`s2hk`) or characters only (`s2t`) | owner, 2026-12-13 |
| Traditional is converted from Simplified by code, not written separately by the model | owner, 2026-12-13, accepting the agent's proposal |
| URLs `/zh-hans/` and `/zh-hant/`; `/zh/` moves permanently to `/zh-hans/` | owner, 2026-12-13, accepting the agent's proposal |
| Everything else below | agent's proposal |

## Decision

1. **Language codes.** `LanguageSchema` in `@bd/contracts` becomes `en`,
   `zh-Hans`, `zh-Hant`, `ja` (BCP 47 script subtags). Parsing still takes
   the old value `zh` and reads it as `zh-Hans`, so a `languages` setting
   or a desk form saved before this change keeps working.

2. **Stored rows keep `zh` for Simplified.** No migration rewrites a row,
   and the stored value does not change: Simplified is stored as `zh`, as
   now, and Traditional as `zh-Hant`. One pair of functions in
   `@bd/contracts` maps between the stored value and the language, and only
   the pipeline's writes and the query layer's reads call them. Old and new
   rows are then the same, so no query has to look for two values.
   - The content database has no CHECK on `lang`, so `zh-Hant` rows need
     nothing more.
   - The private database's `subscribers.lang` has
     `CHECK (lang IN ('en', 'zh', 'ja'))`, which SQLite cannot widen
     without copying the table (a two-release change). A Traditional
     subscriber is stored as `lang = 'zh'` with a new nullable column,
     `script`, set to `Hant` (an adding migration). Null means Simplified,
     so every subscriber today stays as they are.

3. **Where Traditional comes from.** Simplified is the only source. A small
   pure package, `@bd/zh-hant`, converts it with
   [opencc-js](https://www.npmjs.com/package/opencc-js) (the `cn2t` build,
   Taiwan phrases, no runtime dependencies, no Babel-family tooling) and
   then applies a checked-in table of overrides, proofread by hand, for
   the phrases OpenCC gets wrong (for example 发布 becomes 釋出 where news
   wants 發布).
   - **Fixed text** (string tables of the site, desk, landing, docs strings,
     mail strings, source descriptions, the docs Markdown): a script writes
     the Traditional tables and pages as generated files, checked in; a
     test fails when one is stale, as for `content.gen.ts`.
   - **Model text** (summaries, corrections, verdict reasons): the model
     keeps writing Simplified only, so no prompt change and no new eval.
     The pipeline adds a `zh-Hant` row, converted, in the same transaction
     as the `zh-Hans` row. That is a new row, never an edit (invariant 4).
     A one-time pipeline step adds `zh-Hant` rows for content written
     before this change. An override added later changes only what is
     written after it.
   - **Predictions** (invariant 5) are decided separately, when the
     pipeline part is built: a prediction is registered once, in one
     language, with a hash of its text. Showing it on Traditional pages
     needs either a converted copy stored beside it at registration or the
     original shown as it is. The owner is asked then.
   - The web Worker does not carry the dictionary; only the pipeline and
     the generating scripts import `@bd/zh-hant`.

4. **URLs.** A language prefix is the code in lower case: `/zh-hans/`,
   `/zh-hant/`. `hreflang` uses the code as it is (`zh-Hans`, `zh-Hant`),
   `og:locale` uses `zh_CN` and `zh_TW`. `/zh` and every `/zh/...` path
   answer 301 with the same path under `/zh-hans/`, query string kept, on
   the site and on the docs site. Pre-1.0 addresses that led to Chinese
   pages go straight to `/zh-hans/`, with no second hop.

5. **Browser language.** `Accept-Language` values `zh-TW`, `zh-HK`, `zh-MO`
   and any `zh-Hant` tag pick Traditional; every other `zh` tag picks
   Simplified. Only when that language is enabled, as today.

6. **Turning it on.** `zh-Hant` is not in the default `languages` setting
   and is not turned on for an instance that already has one; its owner
   turns it on in the desk. The code can then be merged and proofread
   before readers see it.

7. **Names.** The language menu says 简体中文 and 繁體中文. The site's
   Chinese name stays 浪尖, which is the same in both scripts.

8. **Fonts.** The Simplified pages keep Noto Serif SC and Noto Sans SC;
   the Traditional pages get Noto Serif TC slices, and share cards Noto
   Sans and Serif TC subsets, built the same way as the SC ones. CSS that
   selects `:lang(zh)` already matches both.

## Consequences

- Chinese URLs change once. Links already shared keep working through the
  301.
- Traditional reads as converted Simplified, not as text a writer in
  Taiwan would have written. If that is not good enough for summaries,
  the model can be asked to write Traditional itself later, with an eval,
  without changing the rest.
- A wrong conversion of a proper name in a summary stays in rows already
  written; fixing one goes through a correction, as for any other error.
- The pipeline Worker and local mode's executables grow by the `cn2t`
  dictionary (about 1.1 MB before compression).
- A search on a Traditional page looks only at Traditional text; a query
  typed in Simplified there finds nothing until a reverse conversion is
  added, which is left for later.

## Shapes considered

- **The model writes Traditional too.** About a third more output tokens
  per summary, a prompt change and a new eval, and two Chinese texts that
  can disagree.
- **Convert when a page is read.** Keeps the database unchanged, but puts
  the dictionary in the web Worker and the conversion on every uncached
  read, and the stored text would no longer be what readers saw.
- **Region codes (`zh-CN`, `zh-TW`)** in URLs. The split is by script, and
  readers in Hong Kong, Macau or Singapore are not named by them.
- **Keep `zh` as the code for Simplified.** No alias needed, but `zh` and
  `zh-Hant` side by side read as one general and one special language.
- **Hong Kong wording.** Changes characters only; Taiwan wording differs
  more for technology news, where most Traditional readers are.
