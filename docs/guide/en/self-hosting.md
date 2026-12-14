---
title: Self-hosting.
summary: Run your own Breaker Delta, from choosing where it runs to keeping it running.
updated: 2026-12-11
nav: Overview
group: self-hosting
order: 19
---

## What you run

An instance of Breaker Delta is two parts that share one database:

- **The pipeline**: every hour by default it scans the sources, groups
  echoes into topics, decides which topics are waves, writes summaries and
  sends the email. It is the only part that writes.
- **The site**: the front page, topic pages, the feed, the read API at
  `/api/v1`, and the desk at `/admin`, where you set the instance up.

Everything an instance does is decided by its settings, which you change on
the desk. Nothing needs a code change unless you want to add a source
group.

## Choose where it runs

- **On your own computer**: download one file and start it. No account,
  nothing to pay. It runs while the computer is on, and the site is for
  you alone. See [Running](running.md).
- **On a server you keep**: the same file on a machine that stays on, with
  a web server in front of it so others can read the site. See "On a
  server" below.
- **On Cloudflare**: two Workers, a D1 database and an R2 bucket on your
  own account, on the Workers Paid plan. Nothing to keep running, and the
  site is public from the start. See
  [Deploying to Cloudflare](cloudflare.md).

All three run the same code and the same desk. You can start on your
computer and move later: the settings are kept per instance, so set them
again on the new one.

## The steps, in order

1. Start the instance: [Running](running.md) or
   [Deploying to Cloudflare](cloudflare.md).
2. Open the desk at `/admin` and finish first-run setup: who can open the
   desk, what your site is called, who writes the summaries, which sources to read, then the first
   scan. See [the desk](desk.md).
3. Give it a model for summaries, or run on headlines only. Grouping needs
   a model too; on Cloudflare it uses Workers AI with no key. See
   [Models](models.md).
4. Make it yours: the settings in the next section.
5. Turn on email, if you want readers to subscribe. See "Email" below.
6. Keep it running: upgrades, backups and alerts, at the end of this page.

## Make it yours

Open Settings on the desk and look at these first. Each is described on
[Settings](settings.md).

- `siteName`: the name in page titles, the masthead and the email.
- `timeZone`: where your day starts and ends, and when the email goes out.
- `languages`: the site's languages, and the languages summaries are
  written in. Fewer languages means fewer model calls.
- `canonicalOrigin`: your site's public address, for example
  `https://news.example.com`. Share cards use it, search engines index
  the site there only (no page is indexed until it is set), and sources
  see it as your contact address.
- `sourceRepository`: where the footer's GitHub link goes. If you run
  changed code, point it at your fork; empty removes the link.
- `docsUrl`: docs for your readers, linked from the footer; empty removes
  the link.
- `privacyEmail` and `correctionsEmail`: the addresses the privacy and
  terms pages give readers. With email on, set both.
- `keywordsInclude` and `keywordsExclude`: narrow the echoes to your
  subject.
- `waveThreshold`: how many independent sources must agree before a topic
  is a wave.
- The source groups, below the settings: switch off the ones you do not
  want.

## Email

Readers can subscribe to a morning and a weekly edition. Mail is off until
you turn it on:

- **On your computer or a server**: set `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_USER` and `SMTP_PASSWORD` (see [Running](running.md)), then on the
  desk set `mailDelivery` to `smtp` and `mailFromAddress`.
- **On Cloudflare**: Cloudflare's Email Sending, set up in
  [Deploying to Cloudflare](cloudflare.md), "Email", then `mailDelivery` to
  `cloudflare` and `mailFromAddress`.

The desk's Mail tab then sends a test and shows the next edition. Set
`privacyEmail` too: the privacy page tells subscribers where to ask for
their data.

## On a server

The downloaded program listens on 127.0.0.1 only. To let others read the
site, run it on the server and put a web server in front of the site's
port, 8788. Do not expose the pipeline's port, 8787. With Caddy, which
also gets the certificate:

```
news.example.com {
	reverse_proxy 127.0.0.1:8788
}
```

The desk's default sign-in, this machine only, refuses requests that come
through the web server. Set a password before you start it:
`DESK_SIGN_IN=password` and `DESK_PASSWORD` (see [the desk](desk.md)).

To keep it running, let the system start it. A systemd unit, with the
program in `/opt/breaker-delta` and its data in `/var/lib/breaker-delta`:

```ini
[Unit]
Description=Breaker Delta
After=network-online.target

[Service]
ExecStart=/opt/breaker-delta/breaker-delta
Environment=BD_DATA_DIR=/var/lib/breaker-delta
Environment=DESK_SIGN_IN=password
EnvironmentFile=/etc/breaker-delta.env
Restart=on-failure
TimeoutStopSec=600

[Install]
WantedBy=multi-user.target
```

Put `DESK_PASSWORD` and the model keys in `/etc/breaker-delta.env`,
readable by root only. Stopping the service is like Ctrl+C: a run in
progress may finish first, for up to `TimeoutStopSec`. Then set `canonicalOrigin` to the public address.

## Keep it running

- **Upgrades.** A new release is on the
  [Releases page](https://github.com/daiyanze/breaker-delta/releases). On
  your computer or a server, follow "Upgrading" in [Running](running.md);
  on Cloudflare, "Updating" in [Deploying to Cloudflare](cloudflare.md).
  Upgrades only add to the database, and settings you changed are kept.
- **Backups.** On your computer or a server, copy the data folder while the
  program is stopped. On Cloudflare, D1 keeps 30 days of history for
  restoring (`wrangler d1 time-travel`), and
  `bun x --bun wrangler d1 export bd-content --remote --output backup.sql`
  takes a copy you keep.
- **Is it running?** The pipeline's `/health` gives the last run. The
  desk's Scans tab has every run and what went wrong in it.
- **Alerts.** With email on, set `ALERT_EMAIL` and you are mailed when runs
  stop (setting `alertMissedRuns`) or a verdict waits too long for you.
- **Verdicts.** Fourteen days after a wave forms, its test comes due and
  the model proposes a verdict. It is published only when you confirm it
  on the desk.
