---
title: Deploying to Cloudflare.
summary: Run your own Breaker Delta as two Workers on your own Cloudflare account.
updated: 2026-12-13
group: self-hosting
order: 24
---

## What you get

The pipeline (`bd-pipeline`) and the site (`bd-web`) run as two Workers,
with a D1 database and an R2 bucket. It runs the same code as the
program on your machine.

## Before you start

> [!WARNING]
> **This needs the Workers Paid plan.** A full run does not fit the free
> plan's limits on subrequests, CPU time and database writes, and you find
> out from a failed run, not from the deploy. To run without paying, use
> [the program on your machine](running.md).

- **A Cloudflare account on the Workers Paid plan.**
- **R2 turned on**: open R2 in the dashboard once and accept its plan.
- **A `workers.dev` subdomain**: open Workers & Pages once and pick one.
- **git** and [Bun](https://bun.sh).

Every command below runs from the root of your clone.

## 1. Get the code and sign in

```sh
git clone https://github.com/daiyanze/breaker-delta.git
cd breaker-delta
bun install
bun x --bun wrangler login
bun x --bun wrangler whoami
```

Fork the repository first if you want to keep your changes or deploy from
GitHub Actions. On a machine with no browser, create an account API token
with Workers Admin, D1 Edit, Workers R2 Storage Edit and Account Settings
Read, and set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` instead
of `login`.

## 2. Create the databases and the bucket

```sh
bun x --bun wrangler d1 create bd-content
bun x --bun wrangler d1 create bd-private
bun x --bun wrangler r2 bucket create bd-blobs
bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
```

`bd-content` holds what the site shows; `bd-private` holds the mailing
list, which the site never reads. If `d1 create` offers to add a database
to a configuration file, answer no: the last line writes both IDs into
the Workers' `wrangler.jsonc`. Keep that change in your own fork.

## 3. Create the tables

```sh
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-private --remote)
```

## 4. Deploy the two Workers

First set `SITE_ORIGIN` in `apps/pipeline/wrangler.jsonc` to your site's
address, `https://bd-web.<subdomain>.workers.dev` until you have a domain
of your own. The links in the emails use it; the one checked in is this
project's own site.

The Workers bind each other, and Cloudflare refuses a binding to a Worker
that does not exist yet, so the first deploy puts a stand-in site in place
first:

```sh
bun x --bun wrangler deploy scripts/deploy/web-placeholder.js --name bd-web --compatibility-date 2026-11-01
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

The stand-in is needed once per account. The pipeline checks every 15
minutes whether a run is due, so the first run starts within 15 minutes.
Check it at `https://bd-pipeline.<subdomain>.workers.dev/health`, then
open `https://bd-web.<subdomain>.workers.dev/`.

## 5. Open the desk

On Cloudflare the desk's default sign-in lets nobody in. The simplest
method is a password:

```sh
(cd apps/web && bun x --bun wrangler secret put DESK_SIGN_IN)
(cd apps/web && bun x --bun wrangler secret put DESK_PASSWORD)
```

Type `password` at the first prompt and a long password at the second.
The other methods are on [the desk](desk.md) page. Then open `/admin` and
finish first-run setup.

## 6. Give it a model

Grouping already runs on Workers AI, on the account's free allowance, with
no key. For summaries, set at least one key as a secret of the pipeline:

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GEMINI_API_KEY)
```

[Models](models.md) explains the chains and the other keys.

## Optional secrets

Each turns on a route of the pipeline, for requests with
`Authorization: Bearer <value>`:

- `PROBE_TOKEN`: `/__tick`, start a run now, and `/__probe`, can each
  source be reached.
- `REPORT_TOKEN`: `/__report`, run counts, model usage and open alerts.

Set them with `bun x --bun wrangler secret put <name>` from
`apps/pipeline`.

## Email

Until these steps are done, nothing is mailed and the subscribe form is
refused. Run the commands from `apps/pipeline`.

The mailing list's database, `bd-private`, was made in steps 2 and 3.
Set the secret that signs the subscription links, once (a new one
breaks every link already sent), and your address for alerts:

```sh
openssl rand -base64 32 | bun x --bun wrangler secret put SUBSCRIBE_SECRET
bun x --bun wrangler secret put ALERT_EMAIL
```

Then:

1. Verify a sending domain in Cloudflare's Email Sending. The pipeline
   already binds it as `EMAIL` in `apps/pipeline/wrangler.jsonc`; check
   that `SITE_ORIGIN` there is the site's public address.
2. Deploy the pipeline again. In the desk's Settings, set `mailDelivery`
   to `cloudflare` and `mailFromAddress` to an address at the verified
   domain.
3. Subscribe with your own address and check that the mail arrives.

## Updating

```sh
git pull
bun install
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-private --remote)
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

Migrations only add tables, columns and indexes, so applying them before
deploying the new code leaves the running Workers working. If `git pull`
reports a conflict in a `wrangler.jsonc`, keep your database's ID.

## Deploying from GitHub Actions

In a fork, `.github/workflows/deploy.yml` does the same on every push to
`main`: it runs the checks, applies `bd-content`'s migrations and deploys
the Workers. To use it:

1. Create an API token as in step 1, and in the fork's settings an
   environment named `production` with two secrets,
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
2. Commit the `wrangler.jsonc` changes of steps 2 and 4 to `main`.
3. Delete the "Deploy landing" and "Deploy docs" steps: they deploy this
   project's own landing page and docs, which an instance does not need.

The workflow does not apply `bd-private`'s migrations. After each
upgrade, run that line of "Updating" by hand; when nothing is new it
changes nothing.

## Your own domain

Add a route to `apps/web/wrangler.jsonc`, for example
`"routes": [{ "pattern": "news.example.com", "custom_domain": true }]`,
for a domain on the same account, and deploy `bd-web` again. Then set
`SITE_ORIGIN` in `apps/pipeline/wrangler.jsonc` to the new address and
deploy `bd-pipeline`, so the emails' links use it.

## When something is wrong

- **`Worker bd-web does not exist`** on the first deploy of the pipeline:
  deploy the stand-in, the first line of step 4.
- **`database ... could not be found`**: the configurations still name
  another account's database. Run the last line of step 2.
- **`this account has no database named bd-private`** from that line:
  create it, the second line of step 2.
- **The site answers 503 "bd-web is being set up"**: the stand-in is still
  in place. Deploy `apps/web`.
- **No waves and no `lastRun` in `/health`**: no run has finished yet.
  Wait for the next quarter hour, or set `PROBE_TOKEN` and call `/__tick`.
- **`stored settings are invalid`**: a setting is out of its range. Put
  the old value back in the desk.
