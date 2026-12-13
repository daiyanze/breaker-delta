---
title: Breaker Delta docs.
summary: How to read Breaker Delta, and how to run your own.
updated: 2026-12-13
nav: Introduction
group: start
order: 0
cards: reading running self-hosting desk
---

## What is here

Breaker Delta collects echoes from many sources, groups them into topics,
and calls a topic a wave when enough independent sources carry it. These
pages explain how to read it and how to run your own. Every page is in the
list beside this one.

## Where it runs

All three run the same code and the same desk.

|  | Your computer | A server you keep | Cloudflare |
| --- | --- | --- | --- |
| What it costs | Nothing | The server | The Workers Paid plan |
| Who can read the site | Only you | Anyone | Anyone |
| What you need | One downloaded file | The same file, a machine that stays on and a web server in front of it | A Cloudflare account, git and Bun |
| Read | [Running](running.md) | [Self-hosting](self-hosting.md) | [Deploying to Cloudflare](cloudflare.md) |

## How it fits together

1. **Sources**: feeds and sites, in fetch groups. A group of many sites,
   such as official blogs, counts as one source.
2. **The pipeline** (`bd-pipeline`): every hour by default it fetches the
   sources, groups echoes into topics, decides which topics are waves and
   how high, writes summaries and sends the email. It is the only part
   that writes.
3. **The databases**: the content the site shows, and a private one with
   the mailing list. D1 on Cloudflare, SQLite files on your machine.
4. **The site** (`bd-web`): the front page, topic pages, the feed, the
   read API at `/api/v1` and the desk at `/admin`. It only reads.

A model proposes how echoes group and writes the summaries. Whether a
topic is a wave, its height and its rank are decided by code. See
[Reading](reading.md) and [Models](models.md).

## Elsewhere

The code, its issues and the development notes are on
[GitHub](https://github.com/daiyanze/breaker-delta).
