---
title: Reading.
summary: What Breaker Delta collects, and when a story counts as a wave.
updated: 2026-12-11
nav: Reading
group: reading
order: 10
---

## What Breaker Delta is

Breaker Delta reads the places where news tends to start, on a schedule,
and keeps only the stories that several independent sources agree on. It
then checks, in public, whether what it said about each story held up.

The numbers on these pages are an instance's defaults. Whoever runs a site
can change them, so each one names the setting it comes from. A site's own
About page states the main values it uses.

## Echoes

An echo is one item on one source: a forum post, a repository, a lab's blog
post, a news article. It is identified by its URL and shown with the
source's own headline, never rewritten.

The site reads its sources once a run. A run starts every 60 minutes by
default (setting `runIntervalMinutes`).

## Topics

A topic is a set of echoes about the same thing. A model proposes which
topic each new echo belongs to; code checks the answer and stores only the
IDs of echoes it was given. A model never writes a link or a source name
that the site shows.

## Waves

A topic becomes a wave when its echoes come from enough independent
sources: 3 by default (setting `waveThreshold`). Code decides this, never
the model.

Sources are read in fetch groups, and a whole group counts as one source,
however many outlets or accounts it holds. Ten outlets repeating one wire
story are one voice, not ten. The site's Sources page lists every group it
reads.

Once a topic is a wave it stays one. If a later split leaves it fewer
sources, its summary and its test stay.

## What a model does, and what code does

- **A model writes** the topic's name, the summary and its translations,
  and the wording of the wave's test.
- **Code decides** whether a topic is a wave, its height and its rank, when
  the test is locked and when it is due, and whether a summary carries a
  warning label.

## Read on

- [The front page and a topic page](front-page.md): wave height, rising,
  going flat and the seven kinds of change.
- [The track record](track-record.md): the test each wave gets and how it
  is judged.
- [Following along](following.md): editions, search, the feed and the email.
