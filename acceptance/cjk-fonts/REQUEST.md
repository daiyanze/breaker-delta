Work issue #376 [M3-17a] First visit to a Chinese or Japanese page downloads about 2 MB of fonts.

## Summary
The first visit to a Chinese or Japanese page downloads 1.5 to 1.8 MB of Noto font slices. Found by the M3-17 accessibility and performance pass (#72).

## Measured
Local site, `busy` fixtures, empty cache, 375 px, until the network is idle (HTML, CSS and JS counted at gzip size):

| Page | Weight | Of which Noto |
| --- | --- | --- |
| `/zh/` | 2024 KiB | about 1.7 MB, 36 slices (Serif SC and Sans SC) |
| `/zh/topic/<slug>` | 2082 KiB | |
| `/zh/changes` | 1874 KiB | |
| `/ja/` | 1771 KiB | about 1.5 MB |
| `/ja/topic/<slug>` | 1674 KiB | |

The English front page is about 250 KiB: 13 KiB HTML, 41 KiB CSS, 179 KiB fonts, 15 KiB JS (plus icons). The slices are already split by `unicode-range` (#147), and they are cached across pages, so the cost falls on the first page a reader opens. Running text in Chinese touches many slices, since the common characters are spread over them. The Latin italic Fraunces file (80 KiB) also loads on Chinese and Japanese pages, where #147 replaces italic with weight 500. Whether any Latin run there still uses it was not checked.

## Options (owner's call)
1. Subset the Noto files at build time to the characters the site's own strings use, and leave echo titles to the system font. The smallest download, but echo titles change face.
2. Drop one family on CJK pages, for example body text in the system's sans (PingFang, Hiragino, Noto Sans CJK on Android) and Noto only for headlines. About half the weight.
3. Keep it, and set a page-weight budget in settings (invariant 9) that these pages meet.

Options 1 and 2 change type on every Chinese and Japanese state, so the `screenshots` job moves many pictures. That is why this is ticketed and not done in #72.

## Acceptance criteria
- [ ] The owner picks an option.
- [ ] The first visit to `/zh/` and `/ja/` weighs what the chosen option says, measured the way above.

Owner's decision (2026-12-05): option 2. Body text on Chinese and Japanese pages uses the system's sans (PingFang, Hiragino, Noto Sans CJK on Android); Noto stays only for headlines. About half the weight. Screenshot changes for the zh and ja states are accepted.
