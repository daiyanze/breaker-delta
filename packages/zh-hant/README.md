# @bd/zh-hant

Simplified to Traditional Chinese, Taiwan wording (ADR 0032): OpenCC's
`s2twp` conversion ([opencc-js](https://www.npmjs.com/package/opencc-js),
the `cn2t` build) and then the hand-proofread rows of `src/overrides.ts`.

- `toTraditional(text)`: pure, no IO.
- Imported by the pipeline (model text, written as new `zh-Hant` rows) and
  by the scripts that generate the Traditional string tables and docs. The
  web Worker never imports it, so it does not carry the dictionaries.
- Size: about 1.1 MB minified, about 450 KB gzipped, in whatever bundles it.

A wrong conversion is fixed by a row in `src/overrides.ts`, with the reason.
