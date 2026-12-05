# Evidence: m3-08-echoes

**pass** · 1 of 1 checks pass · head bc8b56f9 · plan 9965df0 · lock 6ccd6f6fc1f2
2026-12-05T03:08:56.867Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Topics that are not waves yet, showing original titles and links only. (1-no-model-text.mjs requires each echo not yet in a wave, from the fixtures' Echoes read model, to be listed by its original title and its own link, and requires no model-written text; it does not prove that nothing else is shown, nor that the read model's "not in a wave" matches the pipeline's topics, and that part passes today)
- not covered: `bun run check` passes
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> [M3-08] Echoes page
> ## Summary
> Topics that are not waves yet, showing original titles and links only.
> 
> ## Acceptance criteria
> - [ ] The page contains no model-written text.
> 
> ## Depends on
> - M3-02 (#57)
> - #104 to #107 (UI-01 to UI-04: tokens, themes, layout, languages)
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.
> 
> ## Updated 2026-11-23
> M3-03 (#58) and M3-04 (#59) are closed as covered by UI-01 to UI-04, so Depends on now names #104 to #107 in their place.

## Project tests: pass

`bun test`

## Passed

### 1-no-model-text.mjs: pass

Before, at the lock (1):
```
FAIL: /echoes?set=busy: shows model text "Open-weights model" | /echoes?set=busy: shows model text "Founder CEO ousted" | /echoes?set=busy: shows model text "AI lab sued over agents" | /echoes?set=busy: shows model text "Six banks offline" | /zh/echoes?set=busy: shows model text "创始人 CEO 出局" | /zh/echoes?set=busy: shows model text "AI 实验室因智能体被诉" | /zh/echoes?set=busy: shows model text "六家银行宕机" | /ja/echoes?set=busy: shows model text "創業者 CEO 解任" | /ja/echoes?set=busy: shows model text "AI 研究所がエージェントで提訴" | /ja/echoes?set=busy: shows model text "6 銀行が停止" | /echoes?set=quiet: shows model text "Open-weights model"
```
Now (0):
```
PASS: 7 Echoes pages (every fixture set and language) list each echo not yet in a wave by its original title and link and show none of 138 model-written texts
```
