---
title: Questions.
summary: Short answers to what readers and people running a site ask most.
updated: 2026-12-13
nav: Questions
group: reference
order: 32
---

## Reading

- **Why is a story I saw everywhere not a wave?** A wave needs enough
  independent sources, and a group of related sites counts as one. Ten
  articles from one fetch group are one source ([Reading](reading.md#waves)).
- **Who wrote this summary?** A model, from the echoes' text. Code checked
  it before it was published, and adds a label when it rests on too few
  first-hand sources or on titles only
  ([The front page and a topic page](front-page.md#summaries-and-their-labels)).
- **Can a summary change?** A new version is published next to the old
  one, and a correction or withdrawal is shown as such. Nothing is edited
  in place.
- **What does the hit rate count?** Each wave gets one test when it forms,
  and the record counts how many tests held up
  ([The track record](track-record.md)).

## Running a site

- **What does it cost?** Nothing on your own computer. On Cloudflare a
  full run needs the Workers Paid plan. A model may cost money, depending
  on the one you give it ([Models](models.md)).
- **Do I need a model?** Yes. Grouping echoes into topics takes one, and
  without topics there are no waves. On Cloudflare the default chain
  starts with Workers AI, which needs no key; on your machine, set one
  provider's key ([Models](models.md#the-default-chains)).
- **Can I change the sources?** On the desk you switch source groups on
  and off and set how often each is fetched. Adding a new group is a
  change to the code ([The desk](desk.md#settings)).
- **How do I upgrade?** On your machine, stop the program, copy the data
  folder and start the new release
  ([Running](running.md#upgrading)). On Cloudflare, see
  [Updating](cloudflare.md#updating).
- **Where are my subscribers' addresses?** In the private database only,
  which the site never reads.

## The project

- **Is it open source?** Yes, under the Apache License 2.0, at
  [daiyanze/breaker-delta](https://github.com/daiyanze/breaker-delta).
- **Where do I report a problem?** In the repository's issues. Say where
  it runs and which release.
