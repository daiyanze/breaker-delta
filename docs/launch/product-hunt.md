# Product Hunt assets

Drafts for the Product Hunt launch (M6-05, #100). The owner's review of the
pull request that adds this page is the approval; edit the text there. The
pictures are local mode on sample data (`READ_SOURCE=fixtures`), taken by
`bun apps/web/scripts/launch-screens.ts` at the gallery's 1270x760.

## Tagline

News that independent sources agree on, checked in public

## Description

Breaker Delta reads many independent sources every hour and calls a story a wave only when at least two of them agree. Each wave gets a test that can fail, checked 14 days later, and every hit and miss stays on a public track record. Open source; runs locally.

## First comment

Hi Product Hunt! I built Breaker Delta because most news feeds rank what is loud, not what is confirmed.

It works like this. Every hour it collects echoes, single items from many sources, and stacks the ones about the same story. A story becomes a wave only when at least two independent sources agree, and code decides that, never the model. The model only writes the summary, and it can cite sources by ID only, so it cannot invent a link.

When a wave forms, Breaker Delta locks one test that could prove it wrong. Fourteen days later it checks that test against outside reporting, a person confirms the verdict, and the result goes on the track record (/record), misses included.

The whole thing is open source under Apache 2.0: https://github.com/daiyanze/breaker-delta. You can run the pipeline and the site on your own machine with `bun run local`, no cloud account needed. The About page (/about) explains how it all works.

I would love to hear which sources you would add, and what would make you trust (or distrust) a wave.

## Gallery

1. ![The front page: the latest edition, the tallest wave and the index of waves by height](1-front-page.png)
2. ![A topic page: the wave's height, its independent sources and its echoes](2-topic-page.png)
3. ![The track record: every verdict so far, hits and misses](3-track-record.png)
4. ![The front page in the dark theme](4-front-page-dark.png)
