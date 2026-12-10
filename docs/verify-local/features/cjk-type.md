# Read a Chinese or Japanese page

**What it is.** A page in Chinese or Japanese (`<html lang="zh">` or
`"ja"`) is set by its own type rules (#147, design system README
"中文和日文页面", board 35). Headlines use Noto Serif SC or JP, self-hosted, and
body text the system's own Chinese or Japanese sans (#376), both after
Fraunces and Instrument Sans so numbers and Latin text stay in those. Body text is 16px with lines of 1.75. Headlines are
weight 900 with no tracking, lines of 1.16 to 1.3, and from the 960px
breakpoint their own sizes. Where English is italic (kickers, section
notes) these pages use upright weight 500. Lines break strictly, and the
masthead puts the site's local name beside the wordmark: 浪尖, or 波頭 with
its reading なみがしら.

**How to reach it.** `/zh/` and `/ja/` and every page under them, on the
`busy` or `fresh` fixtures (`languages.md`).

**Correct looks like:**

- `get /zh/`: the head links `/client/fonts-zh.css` after `ui.css`, and
  the masthead holds `<span class="Masthead-local">浪尖</span>`. `get /ja/`
  links `/client/fonts-ja.css` and holds
  `<ruby>波頭<rt>なみがしら</rt></ruby>`. `get /` links neither and names
  no Noto.
- In a browser, an English page requests no file under `/fonts/noto/`. A
  Chinese page requests only `noto-*-sc` slices and a Japanese one only
  `noto-*-jp`, for the characters on that page.
- The computed body is `16px` / `28px` with `line-break: strict`. The lead
  headline is weight 900 and tracking 0. At 1440 its size follows
  `--cjk-lead-*`; at 390 it uses the English phone sizes.
- Every number stays in Fraunces: the headline and index numbers, the date,
  the track record's rate and the verdict steps (DevTools Rendered Fonts, or
  CDP `CSS.getPlatformFontsForNode`).
- No line starts with closing punctuation, a small kana or a prolonged
  sound mark.
- An echo title keeps its source's own words and `lang`. On a Chinese page
  an English title is `lang="en"` and set in Fraunces.
- With `/fonts/noto/` blocked, the text is still readable in the system's
  faces (PingFang SC or Songti SC, Hiragino), never invisible: every face
  is `font-display: optional`.
- At 1440 and 390, light and dark: no horizontal scrollbar. At 390 the
  Japanese local name and its reading wrap below the wordmark, because the
  row is too narrow for them.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /zh/
bun scripts/verify-local.ts get /ja/
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts down
```

`get` shows the markup only. Fonts, line starts and widths need a browser
on the site URL that `up` prints.

**Edges.** The site only reads; nothing in the database changes.

- A face is used on the first visit only if it arrives within the browser's
  short optional-font window; otherwise that visit uses the system's face
  and the next one uses Noto. The first visit on a slow line can look
  different from later ones. That is the cost of never hiding text while
  fonts load.
- The rules follow the page's language, not the text's. A Japanese echo
  title on a Chinese page uses the Chinese page's rules, and on an English
  page a Chinese title uses the system's face, since English pages load no
  Noto.
