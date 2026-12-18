# 0037 The wave rules come from radar

Date: 2026-12-18. Status: proposed (agent); the owner accepts it by merging.
Touches no invariant: the rules stay pure and code still decides (invariant
1). Where the rules live changes; what they compute does not.

## Goal

The owner wants the algorithm decoupled from the site (2026-12-18, "把内核
的算法替换成 breakerdelta-radar，这样算法部分就能解耦了"). Reports, the
ranking and an MCP endpoint will read one algorithm, and radar, the
local-first core published as `@breakerdelta/radar`, is where it is
developed.

## Who decided what

| Value | Decided by |
| --- | --- |
| Replace the site's core algorithm with radar | owner, 2026-12-18 |
| First move the v2 rules into radar unchanged, so switching changes no result; change rules in radar only afterwards | owner, 2026-12-18 (decision card, "先对齐，切换后结果不变") |
| Rules exported as `@breakerdelta/radar/topic`, pure, importing nothing outside its folder | agent's proposal |
| `@bd/core` keeps its name and its tests, and re-exports the rules | agent's proposal |
| The "unverified" wording stays in `@bd/core`: it is site text, not a rule | agent's proposal |
| Topic grouping by the assign model, slots and summary queueing stay as they are | agent's proposal |

## Decision

1. `packages/core/src/index.ts` re-exports `@breakerdelta/radar/topic`
   (radar 0.2.0), which holds what `index.ts`, `attention.ts`,
   `fact-gate.ts`, `participant.ts` and `url.ts` held on `develop` at
   d5a8125, byte for byte apart from imports: the types they took from
   `@bd/contracts` (content types, attention axes and weights, risk flags)
   are plain types in radar, and the site's schemas stay assignable to
   them.
2. `packages/core` keeps every test it had. They now run against radar's
   rules and pin the site's behaviour: a radar release that changes a
   result fails them.
3. `scripts/check-deps.ts` lets `packages/core/src` import
   `@breakerdelta/radar/topic` and nothing else from radar. radar's own
   test (`test/core/topic/pure.test.ts`) keeps that folder free of IO,
   clock and runtime APIs, so both Workers bundle it.
4. The version is pinned exactly. A rule change is a radar release plus a
   PR here that bumps the version, with the test changes and, where it
   changes results, an eval or replay result.

## Not done here

- radar's event model (independence by syndication and near-duplicate,
  early score, resonance and ebb) does not yet feed the site. Moving to it
  changes results and is a later decision.
- Topic grouping by radar's recall instead of the assign model.

## Consequences

- `packages/core` is a protected path, and so is this ADR: the owner merges.
- The site needs Bun or a bundler that reads TypeScript in `node_modules`;
  wrangler and Bun both do.
