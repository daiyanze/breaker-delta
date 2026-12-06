# Evidence: cjk-fonts

**pass** · 2 of 2 checks pass · head 1221bbe8 · plan 4042e31 · lock d001b43e6a62
2026-12-05T11:48:30.309Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: Work issue #376 [M3-17a] First visit to a Chinese or Japanese page downloads about 2 MB of fonts. (The problem statement; check 1 measures the first visit after the work.)
- not covered: The first visit to a Chinese or Japanese page downloads 1.5 to 1.8 MB of Noto font slices. (State before the work; check 1 took #376's figures as its baseline and measured the same today: /zh/ 2025 KiB with 1717 KiB Noto, /ja/ 1771 KiB with 1464 KiB.)
- not covered: Found by the M3-17 accessibility and performance pass (#72).
- not covered: Local site, `busy` fixtures, empty cache, 375 px, until the network is idle (HTML, CSS and JS counted at gzip size): (The method, which check 1 follows; not a claim to check.)
- not covered: The table of measured weights for `/zh/`, `/zh/topic/<slug>`, `/zh/changes`, `/ja/`, `/ja/topic/<slug>`. (Before the work; check 1 uses the /zh/ and /ja/ rows as its baseline and checks all five pages fetch no Noto body slices.)
- not covered: The English front page is about 250 KiB: 13 KiB HTML, 41 KiB CSS, 179 KiB fonts, 15 KiB JS (plus icons). (Context; the English page is not part of the chosen option.)
- not covered: The slices are already split by `unicode-range` (#147), and they are cached across pages, so the cost falls on the first page a reader opens.
- not covered: Running text in Chinese touches many slices, since the common characters are spread over them.
- not covered: The Latin italic Fraunces file (80 KiB) also loads on Chinese and Japanese pages, where #147 replaces italic with weight 500. (Observation; no criterion asks to drop it. Check 1 counts it in the page weight.)
- not covered: Whether any Latin run there still uses it was not checked.
- not covered: Options 1 and 3 (subset the Noto files; keep it and set a page-weight budget). (Not chosen.)
- not covered: Options 1 and 2 change type on every Chinese and Japanese state, so the `screenshots` job moves many pictures.
- not covered: That is why this is ticketed and not done in #72.
- not covered: The owner picks an option. (The pick, option 2, is written in the request itself; nothing in the repository or the running site shows it.)
- not verified: Body text on Chinese and Japanese pages uses the system's sans (PingFang, Hiragino, Noto Sans CJK on Android); Noto stays only for headlines. (Check 2 asks headless Chromium on the machine that runs it which font drew each Han and kana glyph: no downloaded Noto Sans, at least half in a system font, every h1 to h3 in Noto Serif. On macOS that system font is PingFang SC or Hiragino Kaku Gothic; iPhone and Android, where Noto Sans CJK would draw it, are not seen. Headlines are taken as h1 to h3 elements; other text the site sets in the display family is not judged one way or the other beyond the half share.)
- not covered: Screenshot changes for the zh and ja states are accepted. (A permission, not a behaviour; check 2 saves a picture of /zh/ and /ja/ at 375 px into $ONUS_PICTURES.)

## Request

> Work issue #376 [M3-17a] First visit to a Chinese or Japanese page downloads about 2 MB of fonts.
> 
> ## Summary
> The first visit to a Chinese or Japanese page downloads 1.5 to 1.8 MB of Noto font slices. Found by the M3-17 accessibility and performance pass (#72).
> 
> ## Measured
> Local site, `busy` fixtures, empty cache, 375 px, until the network is idle (HTML, CSS and JS counted at gzip size):
> 
> | Page | Weight | Of which Noto |
> | --- | --- | --- |
> | `/zh/` | 2024 KiB | about 1.7 MB, 36 slices (Serif SC and Sans SC) |
> | `/zh/topic/<slug>` | 2082 KiB | |
> | `/zh/changes` | 1874 KiB | |
> | `/ja/` | 1771 KiB | about 1.5 MB |
> | `/ja/topic/<slug>` | 1674 KiB | |
> 
> The English front page is about 250 KiB: 13 KiB HTML, 41 KiB CSS, 179 KiB fonts, 15 KiB JS (plus icons). The slices are already split by `unicode-range` (#147), and they are cached across pages, so the cost falls on the first page a reader opens. Running text in Chinese touches many slices, since the common characters are spread over them. The Latin italic Fraunces file (80 KiB) also loads on Chinese and Japanese pages, where #147 replaces italic with weight 500. Whether any Latin run there still uses it was not checked.
> 
> ## Options (owner's call)
> 1. Subset the Noto files at build time to the characters the site's own strings use, and leave echo titles to the system font. The smallest download, but echo titles change face.
> 2. Drop one family on CJK pages, for example body text in the system's sans (PingFang, Hiragino, Noto Sans CJK on Android) and Noto only for headlines. About half the weight.
> 3. Keep it, and set a page-weight budget in settings (invariant 9) that these pages meet.
> 
> Options 1 and 2 change type on every Chinese and Japanese state, so the `screenshots` job moves many pictures. That is why this is ticketed and not done in #72.
> 
> ## Acceptance criteria
> - [ ] The owner picks an option.
> - [ ] The first visit to `/zh/` and `/ja/` weighs what the chosen option says, measured the way above.
> 
> Owner's decision (2026-12-05): option 2. Body text on Chinese and Japanese pages uses the system's sans (PingFang, Hiragino, Noto Sans CJK on Android); Noto stays only for headlines. About half the weight. Screenshot changes for the zh and ja states are accepted.

## Project tests: pass

`bun test`

## Passed

### 1-first-visit-weight.mjs: pass

Before, at the lock (1):
```
FAIL: /zh/ still fetches 12 Noto body (non-serif) slices, 684 KiB (/fonts/noto/noto-sans-sc-119-wght-normal.woff2, ...); /zh/ fetches 1717 KiB of Noto, over 1116 KiB (about half of 1717 KiB); /zh/ weighs 2028 KiB, over 1423 KiB; /zh/topic/chipmaker-board-founder-ceo still fetches 14 Noto body (non-serif) slices, 809 KiB (/fonts/noto/noto-sans-sc-119-wght-normal.woff2, ...); /zh/changes still fetches 12 Noto body (non-serif) slices, 688 KiB (/fonts/noto/noto-sans-sc-119-wght-normal.woff2, ...); /ja/ still fetches 29 Noto body (non-serif) slices, 617 KiB (/fonts/noto/noto-sans-jp-118-wght-normal.woff2, ...); /ja/ fetches 1464 KiB of Noto, over 952 KiB (about half of 1464 KiB); /ja/ weighs 1775 KiB, over 1259 KiB; /ja/topic/chipmaker-board-founder-ceo still fetches 29 Noto body (non-serif) slices, 609 KiB (/fonts/noto/noto-sans-jp-118-wght-normal.woff2, ...) [measured: /zh/ 2028 KiB (Noto 1717 KiB), /zh/topic/chipmaker-board-founder-ceo 2086 KiB (Noto 1782 KiB), /zh/changes 1878 KiB (Noto 1581 KiB), /ja/ 1775 KiB (Noto 1464 KiB), /ja/topic/chipmaker-board-founder-ceo 1678 KiB (Noto 1375 KiB)]
```
Now (0):
```
PASS: on a first visit at 375 px (busy fixtures, empty cache) the zh and ja pages fetch only Noto Serif slices, and /zh/ and /ja/ carry about half the Noto weight of #376: /zh/ 1312 KiB (Noto 1033 KiB), /zh/topic/chipmaker-board-founder-ceo 1245 KiB (Noto 973 KiB), /zh/changes 1159 KiB (Noto 894 KiB), /ja/ 1127 KiB (Noto 847 KiB), /ja/topic/chipmaker-board-founder-ceo 1038 KiB (Noto 766 KiB)
```

### 2-body-system-sans.mjs: pass

Before, at the lock (1):
```
FAIL: /zh/: 542 of 906 Han/kana glyphs drawn with a downloaded non-serif face (e.g. "11月"); /zh/: only 0% of Han/kana glyphs drawn with a system font, under 50%; /zh/topic/chipmaker-board-founder-ceo: 681 of 827 Han/kana glyphs drawn with a downloaded non-serif face (e.g. "11月"); /zh/topic/chipmaker-board-founder-ceo: only 0% of Han/kana glyphs drawn with a system font, under 50%; /ja/: 758 of 1255 Han/kana glyphs drawn with a downloaded non-serif face (e.g. "11月"); /ja/: only 0% of Han/kana glyphs drawn with a system font, under 50%; /ja/topic/chipmaker-board-founder-ceo: 877 of 1058 Han/kana glyphs drawn with a downloaded non-serif face (e.g. "11月"); /ja/topic/chipmaker-board-founder-ceo: only 0% of Han/kana glyphs drawn with a system font, under 50% [seen: /zh/ system 0% (none), Noto Serif 364, other downloaded 542; /zh/topic/chipmaker-board-founder-ceo system 0% (none), Noto Serif 146, other downloaded 681; /ja/ system 0% (none), Noto Serif 497, other downloaded 758; /ja/topic/chipmaker-board-founder-ceo system 0% (none), Noto Serif 181, other downloaded 877]
```
Now (0):
```
PASS: on zh and ja front and topic pages (375 px, faces cached) body Han and kana are drawn in the system's sans and every heading in Noto Serif, with no downloaded Noto Sans: /zh/ system 60% (PingFang SC), Noto Serif 364, other downloaded 0; /zh/topic/chipmaker-board-founder-ceo system 82% (PingFang SC), Noto Serif 146, other downloaded 0; /ja/ system 60% (Hiragino Sans), Noto Serif 497, other downloaded 0; /ja/topic/chipmaker-board-founder-ceo system 83% (Hiragino Sans), Noto Serif 181, other downloaded 0
```
![cjk-fonts-ja-375.png](cjk-fonts/2-body-system-sans.mjs/cjk-fonts-ja-375.png)
![cjk-fonts-zh-375.png](cjk-fonts/2-body-system-sans.mjs/cjk-fonts-zh-375.png)
