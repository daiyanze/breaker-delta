# Deploy to Cloudflare

> Running an instance is explained in the guide,
> [cloudflare.md](guide/en/cloudflare.md). This page keeps what contributors need:
> the reasons behind each choice, and the details the guide leaves out.

How to run your own Breaker Delta on your own Cloudflare account: the
pipeline (`bd-pipeline`) and the site (`bd-web`) as two Workers, a D1
database and an R2 bucket. Local mode needs none of this
([local-mode.md](local-mode.md)); both modes run the same code (ADR 0018).

Every command below runs from the root of your clone unless it says
otherwise, and wrangler runs from the repository's own dependencies
(`bun x --bun wrangler`), so its version is the one the project tests with.

## Before you start

- **A Cloudflare account on the Workers Paid plan** ($5 a month). A full
  run does not fit in Workers Free, and you find out from a failed run, not
  from the deploy: on 2026-12-08 this project's own instance ran on
  Free, and 11 of 17 fetch groups and the `publish` step failed with "Too
  many subrequests by single Worker invocation" (#54). A run hits three
  Free limits
  ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
  [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), read
  2026-12-09):
  - **Subrequests:** 50 external ones (fetches, model calls) and 1,000 to
    Cloudflare services per invocation. One run fetches more URLs than that
    before its first model call. Paid allows 10,000.
  - **CPU time:** 10 ms per invocation, a cron trigger included. Paid
    allows 30 seconds by default, 15 minutes for an hourly cron.
  - **D1 rows written:** 100,000 a day; past it, D1 refuses queries until
    00:00 UTC. Paid includes 50 million a month.

  To run Breaker Delta without paying, use local mode
  ([local-mode.md](local-mode.md)): same code, no Cloudflare account.
- **R2 turned on.** In the dashboard, open R2 once and accept its plan (the
  free allowance covers this project's use). Until then, creating a bucket
  fails.
- **A `workers.dev` subdomain.** In the dashboard, open Workers & Pages once
  and pick one. Your Workers will answer at
  `https://bd-web.<subdomain>.workers.dev` and
  `https://bd-pipeline.<subdomain>.workers.dev`.
- **git and [Bun](https://bun.sh).**

## 1. Get the code

```sh
git clone https://github.com/daiyanze/breaker-delta.git
cd breaker-delta
bun install
```

Fork the repository first if you want to keep your own changes (step 3
edits two files) and deploy from GitHub Actions later.

## 2. Sign in

```sh
bun x --bun wrangler login
bun x --bun wrangler whoami
```

`login` opens a browser. On a machine with no browser, make an account API
token instead (dashboard, Manage Account, Account API Tokens, Create Token,
Custom token) with these account permissions, as ADR 0019 lists them for
this project's own token:

- Workers: Admin, at the Workers product scope. Creating a Worker needs
  it; Workers Scripts Edit can only change Workers that already exist.
- D1: Edit
- Workers R2 Storage: Edit
- Account Settings: Read

Then set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the 32 hex
digits in the dashboard's URL) in the shell that runs the commands below.
`whoami` names the account the commands will act on; if you belong to
several, set `CLOUDFLARE_ACCOUNT_ID` to the right one.

## 3. Create the database and the bucket

```sh
bun x --bun wrangler d1 create bd-content
bun x --bun wrangler r2 bucket create bd-blobs
bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
```

If `d1 create` asks whether to add the database to a configuration file,
answer no: the last line does it.

Both `wrangler.jsonc` files name the database by its ID, and the IDs
checked in belong to this project's own account. `scripts/use-database.ts`
reads the database name the configurations bind as `DB`, looks it up in
your account's list of databases, and writes its ID into
`apps/pipeline/wrangler.jsonc` and `apps/web/wrangler.jsonc`. It prints the
name and ID it wrote.

Commit the change to your own fork only. Your database ID means nothing to
anyone else, so leave it out of any pull request to this repository.

The names `bd-content` and `bd-blobs` are the ones the configurations use.
To pick other names, change `database_name` in both files and `bucket_name` in
`apps/pipeline/wrangler.jsonc` (the only one that binds the bucket) before you run this step, and use your names in place of `bd-content` and
`bd-blobs` in the commands of this guide. The script reads the new
database name from the files.

## 4. Create the tables

```sh
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
```

This applies every file in `packages/db/migrations` to the new database.
A migration cannot be undone; on a new database there is nothing to lose.

## 5. Deploy the two Workers

The two Workers bind each other: `bd-pipeline` calls `bd-web` to empty the
site's cache after a run (`SITE`), and `bd-web` calls `bd-pipeline` for share
cards and the desk (`CARDS`, `DESK`). Cloudflare refuses a binding to a
Worker the account does not have yet, so the first deploy puts a stand-in
`bd-web` in place first. It has no bindings and answers 503 until the real
site replaces it a minute later.

```sh
bun x --bun wrangler deploy scripts/deploy/web-placeholder.js --name bd-web --compatibility-date 2026-11-01
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

Run the first line from the repository root, where there is no
`wrangler.jsonc`, so wrangler takes only the arguments given. It is needed
once per account: after that both Workers exist and either can be deployed
on its own. Deploy `bd-pipeline` before `bd-web` when a change touches
both, as `deploy.yml` does.

`deploy.yml` then deploys a third Worker, the official landing page
(`bd-landing`, ADR 0026), which binds the other two. A self-hosted instance
does not need it: drop its steps from your copies of `deploy.yml`,
`preview.yml` (the preview, its smoke test and its cleanup) and `ci.yml`
(the dry-run build).

Each deploy prints the Worker's URL. `bd-pipeline` has a cron trigger every
15 minutes; it only checks whether a run is due, and the first run starts
within 15 minutes. Its interval is the `runIntervalMinutes` setting (60 by
default, `docs/settings.md`).

To check, open `https://bd-pipeline.<subdomain>.workers.dev/health`: after
the first run, `lastRun` shows its slot and status. Then open
`https://bd-web.<subdomain>.workers.dev/`.

## 6. Open the desk

The desk (`/admin` on the site) is where you change settings and sources.
On Cloudflare its default sign-in, "this machine only", lets nobody in. Pick
a method (ADR 0011). The simplest is a password:

```sh
(cd apps/web && bun x --bun wrangler secret put DESK_SIGN_IN)
(cd apps/web && bun x --bun wrangler secret put DESK_PASSWORD)
```

Type `password` at the first prompt and a long password at the second.
`DESK_SIGN_IN` is set as a secret rather than a var because `wrangler
deploy` replaces a Worker's vars with the ones in `wrangler.jsonc`, and
keeps its secrets.

The other methods, with the names they read
(`apps/web/src/core/desk/config.ts`):

| `DESK_SIGN_IN` | Also set |
| --- | --- |
| `password` | `DESK_PASSWORD` |
| `access` (Cloudflare Access in front of the site) | `DESK_ACCESS_TEAM` (`<team>.cloudflareaccess.com`), `DESK_ACCESS_AUD` (the application's audience tag), `DESK_EDITORS` (emails, comma-separated) |
| `proxy` (your own sign-in proxy) | `DESK_PROXY_SECRET`, `DESK_EDITORS`, and `DESK_PROXY_HEADER` if it is not `x-forwarded-user` |

A value the site cannot use keeps the desk closed to everyone.

## 7. Give it a model

A new database holds the default provider chains (`docs/providers.md`).
Their first assign provider, Workers AI, is answered through the Worker's
`AI` binding (`wrangler.jsonc`), so assign runs on the account's free
allowance with no secret at all. Every other provider names the secret
that holds its key (`apiKeyRef`) and is left out until that secret is set;
the key itself never goes into the settings. For Groq, for example:

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GROQ_API_KEY)
```

The defaults also name `GEMINI_API_KEY` and `DEEPSEEK_API_KEY` (a paid
fallback). To use other chains, set `assignProviders` and
`summarizeProviders` in the desk's Settings tab (`/admin/settings`), for
example:

```json
[{ "name": "groq", "baseUrl": "https://api.groq.com/openai/v1", "model": "openai/gpt-oss-120b", "apiKeyRef": "GROQ_API_KEY" }]
```

The next run reads the new value. The keys the project uses and where each
comes from are in `docs/providers.md`, "Keys". A provider whose secret is
not set is left out of its chain.

The settings row stores every key, so a database seeded before a default
changed keeps the old value (`docs/settings.md`, "A changed default"). An
instance whose chains are empty, or whose providers all lack their secret,
calls no model, and the desk says so on the Settings tab and on the setup
page (#451). Two ways to the default chains, without writing the settings
row by hand:

- **First-run setup**, step "Who writes the summaries": pick "Recommended:
  the default model chains". Each of its providers whose secret is set is
  tested with one call; then the assign and summarize chains become the
  defaults, each its own chain, and the review chain is left alone. The
  other presets still make one provider every task's chain, and "Skip
  summaries" still empties all three chains. Once the summarize chain can
  call a model, however it was set, the step counts as done and offers no
  preset over it.
- **Settings tab**, "Use the default model chains": sets `assignProviders`
  and `summarizeProviders` to the defaults of the deployed version, keeping
  the job queue first if the summarize chain starts with it. It tests no
  key, and it is audited and kept in the settings history like any other
  change.

## Optional secrets

On `bd-pipeline` (`cd apps/pipeline` first), each one turns on a route that
does not exist without it, for requests with
`Authorization: Bearer <value>`:

| Secret | Route |
| --- | --- |
| `PROBE_TOKEN` | `/__tick` (start a run now) and `/__probe` (can each source be reached) |
| `REPORT_TOKEN` | `/__report` (run counts, model usage of the last days and open alerts, #84) |
| `BD_JOBS_TOKEN` | `/__jobs` (the summarize job queue, ADR 0025): the owner's machine asks for jobs and posts answers. It reads fetched text: keep it out of the repository folder and any coding agent's environment. Also set on the machine running `bun run jobs`, with a Cloudflare Access service token allowed on `bd-pipeline` |
| `ALERT_EMAIL` | the owner's address for alert mail (#84); needs mail on ("Email" below) |
| `SUBSCRIBE_SECRET` | signs the confirm, preferences and unsubscribe links (#81); unset, the mailing list is closed and nothing is mailed ("Email" below) |

Set them with `bun x --bun wrangler secret put <name>` like the others.

## Email

The mailing list, the editions and the alert mail run in `bd-pipeline`
(#81, #82, #83, #84). Its private database `bd-private` holds the
subscribers, sends, deliveries and alert mails; `bd-web` never binds it and
reaches the list through `bd-pipeline`'s `SubscriptionsEntrypoint`. Until
the steps below are done, nothing is mailed, the subscribe form is
refused, and the pipeline runs as before.

1. The private database's id is in `apps/pipeline/wrangler.jsonc`
   (`PRIVATE_DB`). On your own account, create it once and put your id
   there instead:

   ```sh
   cd apps/pipeline
   bun x --bun wrangler d1 create bd-private
   ```

2. Create its tables (`deploy.yml` applies its later migrations with each
   release; without that workflow, run this again after a release that
   adds a private migration):

   ```sh
   bun x --bun wrangler d1 migrations apply bd-private --remote
   ```

3. Set the links' secret and, for alerts, your address. A new
   `SUBSCRIBE_SECRET` makes every link already sent stop working, so set it
   once:

   ```sh
   openssl rand -base64 32 | bun x --bun wrangler secret put SUBSCRIBE_SECRET
   bun x --bun wrangler secret put ALERT_EMAIL
   ```

4. Verify a sending domain in Cloudflare (Email, Email Sending: add the
   domain and the DNS records it shows, then wait until it says verified).
   Then add the `send_email` binding to `apps/pipeline/wrangler.jsonc`
   under the name `EMAIL`, next to `d1_databases`, and deploy:

   ```jsonc
   "send_email": [{ "name": "EMAIL" }],
   ```

5. Change `SITE_ORIGIN` in `apps/pipeline/wrangler.jsonc` `vars` to the
   site's public address: the emails' confirm, preferences and unsubscribe
   links go there. While the site is behind Cloudflare Access, readers
   cannot open those links, so turn mail on when the site is public.

6. On the desk, Settings: set `mailDelivery` to `cloudflare` and
   `mailFromAddress` to an address at the verified domain (and
   `mailFromName` if you like). The subscribe form appears on the site.

7. Subscribe with your own address, open the confirm link, and check that
   the confirmation mail and the next morning edition land in the inbox,
   not in spam.

Bounces Cloudflare reports later are not read yet; a refusal at send time
is recorded on the delivery.

## Deploying on every merge

`.github/workflows/deploy.yml` does steps 4 and 5 (without the stand-in)
on every push to `main` (a release: the owner merges `develop` into
`main`), in a GitHub environment named `production`. In
your fork, create that environment, add the secrets
`CLOUDFLARE_API_TOKEN` (a token with Workers Scripts Edit, D1 Edit and
Account Settings Read on your account) and `CLOUDFLARE_ACCOUNT_ID`, and let
it deploy from `main` only. The official instance deploys on merge with no
approval step; add yourself as a required reviewer if you want one.
Workers Scripts Edit changes only Workers that exist, so the first deploy
of each Worker is yours by hand (steps 4 and 5; for `bd-landing`, the
cutover's step 4).
The job applies the pending migrations of `bd-content` and `bd-private`,
before it deploys anything, and they cannot be undone: read them in
the release PR before you merge it (or, with a reviewer set, before you
approve the deployment).

Once the deployment succeeds, its `release` job (`release-record.yml`)
tags the commit with the next version and creates a GitHub Release that
lists the PRs it shipped and the migrations it applied, then attaches local
mode's executables. A rejected or failed deployment records nothing; the
next run records every release commit on `main` that has no tag yet,
oldest first, so nothing is run by hand.

## The docs site

`bd-docs` (ADR 0028) serves the docs from `apps/docs`: no database, no
binding, and no route in its configuration. `deploy.yml` deploys it with
each release; `docs.yml` deploys it from `develop` when a push changes
only the docs' text (`docs/guide`) and no unreleased change touches the
docs together with code. Set it up once, as the owner:

1. Deploy it the first time by hand (the token edits only Workers that
   exist): `cd apps/docs && bun x --bun wrangler deploy`.
2. Create a GitHub environment `docs` with the same two secrets as
   `production` (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), and
   let it deploy from `develop` only. No reviewer: a docs fix ships on
   merge.
3. Bind the domain: **Workers & Pages → bd-docs → Settings → Domains &
   Routes → Add → Custom domain**, `doc.breakerdelta.com`. Check
   `https://doc.breakerdelta.com/health` answers `{"ok":true}`.

Locally, `bun run docs` writes the pages from `docs/guide` and serves them
on port 8791 (`BD_DOCS_PORT`).

### Retiring the old docs site (#564)

The old `docs.breakerdelta.com` is the Cloudflare Pages project
`breaker-delta-docs`, still showing the old project's content. Once
`doc.breakerdelta.com` answers, the owner moves readers over:

1. Stop the old project building: **Workers & Pages →
   breaker-delta-docs → Settings → Build → Branch control**, turn off
   automatic deployments for `main` and for previews (or delete the
   project once step 2 is in place).
2. Redirect the old address: remove `docs.breakerdelta.com` from that
   project's **Custom domains**, then in the `breakerdelta.com` zone add
   a proxied DNS record for `docs` (for example `AAAA` to `100::`) and a
   **Rules → Redirect Rules** rule: hostname equals
   `docs.breakerdelta.com`, static redirect to
   `https://doc.breakerdelta.com/`, 301 (ADR 0028, section 7). The old
   pages describe a product that is gone, so every path goes to the new
   home page.
3. Link the instance to the docs: in the desk, set **docsUrl** to
   `https://doc.breakerdelta.com` on each official beat. The site's footer
   then shows "Docs". The landing page links there already.

Check: `curl -sI https://docs.breakerdelta.com/anything` answers 301 with
`location: https://doc.breakerdelta.com/`.

## Public data export

`.github/workflows/export.yml` (#85) exports `bd-content` once a day
(03:41 UTC, or by hand from the Actions tab) by the allow-list in
`scripts/data-export.ts` and pushes it to a git repository you name. It
does nothing until you set it up:

1. Create the data repository on GitHub (public, empty).
2. Make an SSH key with no passphrase
   (`ssh-keygen -t ed25519 -N "" -f export-key`) and add `export-key.pub`
   to that repository as a deploy key **with write access**. Use it for
   nothing else.
3. Create a GitHub environment named `data-export` in this repository
   (Deployment branches: `main` only). Give it the secrets
   `BD_EXPORT_DEPLOY_KEY` (the private key's text), `CLOUDFLARE_API_TOKEN`
   (a token with **D1 Edit**, and nothing else) and
   `CLOUDFLARE_ACCOUNT_ID`. D1 Read is not enough: `wrangler d1 export`
   starts an export job on the API, which a D1 Read token is refused
   ("Authentication error [code: 10000]"). The environment needs no
   required reviewer: the workflow writes nothing to Cloudflare.
4. Add the repository variable `BD_EXPORT_REPO`, the data repository's
   SSH remote (`git@github.com:<owner>/<data-repo>.git`; GitHub only,
   its host key is pinned in the workflow). The job is skipped while it
   is empty.
5. Run the workflow once by hand (Actions, `export`, Run workflow) and
   check it is green and the data repository has `manifest.json`. That
   is the only test of the token's permission against the real D1 API.

Each run writes `manifest.json` and `tables/*.jsonl` on `main` and pushes
only when something changed. `bd-private` is never read by the workflow,
but a D1 Edit token can read and change every D1 database on the account
(Cloudflare has no per-database D1 permission), so it is given to the
export step only, in an environment only `main` can use. While D1 exports, other requests to
`bd-content` wait, so the site's reads are slower for that minute; the
run is at a quiet hour for that reason. To rebuild a
content database from it, see `docs/local-mode.md`, "Public data export".

## Updating

```sh
git pull
bun install
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

Migrations only add tables, columns and indexes, so applying them before
the new code is deployed leaves the running Workers working. If `git pull`
reports a conflict in a `wrangler.jsonc`, keep your database ID.

## Custom domain

Add a `routes` entry to `apps/web/wrangler.jsonc` (for example
`"routes": [{ "pattern": "news.example.com", "custom_domain": true }]`) for
a domain on the same account, and deploy `bd-web` again.

A site can live on a subdomain, as the official instance's first beat does
at `ai-tech.breakerdelta.com` (ADR 0026). Bind the subdomain the same way,
then change `SITE_ORIGIN` in `apps/pipeline/wrangler.jsonc` `vars` to the
new address and deploy `bd-pipeline`: the emails' links, and the host
their footer names, come from it. Share cards and the privacy page take the
host from the request, so they need no change; but while two addresses
serve one site (the old domain and the new one), each redraws the other's
share cards (ADR 0022), so move the old address off `bd-web`, or redirect
it, once the new one works.

## Cutover: the landing page on the root domain

The official instance only (ADR 0026, section 14; #494). Today
`breakerdelta.com` is served by something older than this repository
(most likely the old Cloudflare Pages project built from
`breaker-delta-data`), `bd-web` answers on its `workers.dev` address, and
`bd-landing` is not deployed. After the cutover, `breakerdelta.com` is
`bd-landing`, the first beat is `bd-web` at `ai-tech.breakerdelta.com`, and
the site's old paths on the root domain redirect to the beat.

**These steps are the owner's.** An agent writes and changes this runbook,
and opens the pull requests it names; it deploys nothing, binds no domain,
changes no DNS record and approves no deployment. Do the steps in order;
each ends with a check, and each says how to go back.

Before you start:

- Merge what is still open of the landing page (the ADR's amendment #511,
  the 404 page #535, the local verification #536) on `develop`, and read
  `evidence/landing-page.md` (#493), the local check of all three
  languages, both themes and the bd-web-down case.
- `deploy.yml` deploys `bd-landing` with the other two Workers (#492),
  with no route of its own: any production deployment after
  #492 puts it on its `workers.dev` address, where it is public. Until
  step 2, its links and redirects to `ai-tech.breakerdelta.com` go
  nowhere, and its form writes to the real list. Step 4 checks it.
- Note the time: the redirects of step 5 are permanent (301), and a
  browser keeps a 301 it has seen. Check each step's redirects with `curl`,
  not a browser, before you move on.

### 1. Find what serves the root domain today

1. In the Cloudflare dashboard, open **Websites → breakerdelta.com → DNS →
   Records**. Note every record for `breakerdelta.com` and
   `www.breakerdelta.com`: type, target, proxied or not.
2. Open **Workers & Pages** and find the project or Worker that has
   `breakerdelta.com` under **Custom domains** (or a route on it). Note its
   name and kind (Pages or Worker), and whether anything else (another
   subdomain) is bound to it.
3. In **Websites → breakerdelta.com → Rules** (Redirect Rules, Page Rules,
   Bulk Redirects, Transform Rules) and **Workers Routes**, note every rule
   or route that matches `breakerdelta.com` or `www`: one of them can
   answer before the new Worker does. Remove or keep each on purpose in
   step 5.
4. Note the old site's own addresses that readers or search engines know:
   its sitemap, its feed, any path the new site does not have. The landing
   page redirects only the new site's paths (ADR 0026, section 10,
   `apps/landing/src/core/redirects.ts`); any other old path answers 404
   after step 5, unless you add a redirect for it (a pull request to that
   list, or a dashboard redirect rule).
5. From a terminal:
   ```sh
   curl -sI https://breakerdelta.com/ | sed -n '1p;/^server/Ip;/^cf-/Ip'
   curl -sI https://www.breakerdelta.com/ | sed -n '1p;/^location/Ip'
   ```
   Keep the output; it is what step 5 goes back to.

Write what you found in #494.

### 2. Bind `ai-tech.breakerdelta.com` to `bd-web`

1. Prefer the configuration: merge a pull request (an agent may open it)
   that adds `"routes": [{ "pattern": "ai-tech.breakerdelta.com", "custom_domain": true }]`
   to `apps/web/wrangler.jsonc`, and release it (its merge into `main` deploys it);
   the binding then lives in the repository and survives the next deploy.
   (The dashboard works too: **Workers & Pages → bd-web → Settings →
   Domains & Routes → Add → Custom domain**; a later deploy from a config
   without that route may then remove it.) Cloudflare creates the DNS record
   and the certificate. Keep the `workers.dev` address: emails already sent
   have their links on it (step 6).
2. Check, once the certificate is issued (a few minutes):
   ```sh
   curl -s https://ai-tech.breakerdelta.com/health
   curl -sI https://ai-tech.breakerdelta.com/zh-hans/ | sed -n 1p      # 200 while Chinese is an enabled, non-default language
   curl -s https://ai-tech.breakerdelta.com/api/v1/board | head -c 200
   ```
   Open `https://ai-tech.breakerdelta.com/` in a browser: the front page, in
   your language.

Back: remove the custom domain from `bd-web`. Nothing else uses it yet.

### 3. The emails' links go to the beat

1. Merge a pull request that sets `SITE_ORIGIN` in
   `apps/pipeline/wrangler.jsonc` (`vars`) to
   `https://ai-tech.breakerdelta.com` (an agent may open it), and release
   it (its merge into `main` deploys it).
2. Check: subscribe a test address on `https://ai-tech.breakerdelta.com/`;
   the confirmation email's links and the host its footer names are
   `ai-tech.breakerdelta.com`. Open the confirm link: it confirms.

Back: revert the pull request and release the revert. Emails sent in
between keep their links; `bd-web` still answers on both addresses.

### 4. Deploy `bd-landing` and check it on `workers.dev`

1. Any production deployment since #492, steps 2 and 3's
   included, has deployed it (the `deploy` workflow's last step). Check
   that it is there (Workers & Pages lists `bd-landing`); otherwise, or
   if that step failed because the token cannot create it yet, deploy it
   by hand from an up-to-date `main`, signed in to Cloudflare as
   yourself:
   ```sh
   git switch main && git pull
   cd apps/landing && bun x --bun wrangler deploy
   ```
   Its build step writes the client files, fonts and icons into
   `apps/landing/public`. It binds `bd-web` (the live figures) and
   `bd-pipeline`'s `SubscriptionsEntrypoint` (the footer's form), which
   must already be deployed; it binds no database.
2. Check on its `workers.dev` address (the deploy prints it):
   ```sh
   L=https://bd-landing.<your-subdomain>.workers.dev
   for p in / /zh-hans/ /ja/; do curl -sI "$L$p" | sed -n 1p; done           # 200 each
   curl -s "$L/" | grep -o 'class="BeatCard-value"' | wc -l             # 3 (2 with no wave up); 0: the binding failed
   curl -sI "$L/topic/anything" | sed -n '1p;/^location/Ip'              # 301 to the beat
   curl -sI -X POST "$L/unsubscribe?token=x" | sed -n '1p;/^location/Ip' # 308 to the beat
   curl -sI "$L/nowhere" | sed -n 1p                                    # 404
   ```
   On this address the redirects still go to the beat, which is right: the
   beat's address is in `apps/landing/src/core/beats.ts`, not the request's.
   Open the page in a browser in light and dark, wide and narrow, and
   subscribe a test address from its footer: the confirmation email comes
   from the beat, with the beat's links.

Back: leave it: nothing points at it yet. Deleting it
(`bun x --bun wrangler delete` in `apps/landing`) lasts only until the next
production deployment, which deploys it again.

### 5. Move `breakerdelta.com` to `bd-landing`

1. Remove `breakerdelta.com` (and `www.breakerdelta.com`, if step 1 found
   it there) from the custom domains of what step 1 found. The root domain
   is down from here until line 3 is done: do lines 1 to 3 together.
2. In **DNS → Records**, delete any record left for `breakerdelta.com`
   (removing a Pages domain can leave its CNAME behind; a Worker's custom
   domain cannot be added on a name that still has one). Remove or keep
   each rule and route step 1 listed.
3. In **Workers & Pages → bd-landing → Settings → Domains & Routes**, add
   the custom domain `breakerdelta.com`.
4. If `www` should keep working: keep (or create) a **proxied** DNS record
   for `www` (for example an `AAAA` to `100::`), and add a redirect rule from
   `www.breakerdelta.com` to `https://breakerdelta.com` with status 301 that
   keeps the path and the query (a dashboard rule, not code).
3. Check:
   ```sh
   curl -sI https://breakerdelta.com/ | sed -n 1p                              # 200, the landing page
   curl -sI https://breakerdelta.com/topic/anything | sed -n '1p;/^location/Ip' # 301 to ai-tech
   curl -sI https://breakerdelta.com/zh-hans/record | sed -n '1p;/^location/Ip'      # 301 to ai-tech /zh-hans/record
   curl -sI https://breakerdelta.com/feed.xml | sed -n '1p;/^location/Ip'       # 301 to ai-tech
   curl -sI https://breakerdelta.com/robots.txt | sed -n 1p                     # 200, the landing page's
   curl -sI -X POST "https://breakerdelta.com/unsubscribe?token=x" | sed -n '1p;/^location/Ip'  # 308 to ai-tech, query kept
   curl -sI http://breakerdelta.com/ | sed -n '1p;/^location/Ip'               # to https
   curl -sI https://www.breakerdelta.com/zh-hans/ | sed -n '1p;/^location/Ip'       # 301 to https://breakerdelta.com/zh-hans/, if kept
   ```

Back: remove the custom domain from `bd-landing` and add it back to the old
project, with its DNS records and rules as step 1 recorded. A browser, a
feed reader or a search engine that saw a 301 in between keeps going to the
beat for that path, which still works.

### 6. Retire the old site

1. Once step 5 has held for a day or two: delete the old project's
   remaining domains, then the project, or keep it unbound as a record.
2. Decide about the old pipeline that still commits to `breaker-delta-data`
   (stop its schedule, or keep it for its data) and note the decision in
   #494.
3. Keep `bd-web`'s `workers.dev` address for a while: confirmation and
   unsubscribe links in emails sent before step 3 point at it. While both
   addresses serve the site, each redraws the other's share cards (ADR
   0022, and "Custom domain" above), so send readers to the custom domains
   only. Once those emails are old (the confirm links expire in 48 hours;
   give unsubscribe links a few weeks), retire the address with a pull
   request that sets `"workers_dev": false` in `apps/web/wrangler.jsonc`.
   `bd-landing`'s `workers.dev` address can go the same way.

When all six are done, note it in #494 and close it.

## Troubleshooting

- **`binding ... Worker bd-web does not exist` (code 10143)** on the
  first deploy of `bd-pipeline`: the stand-in was not deployed. Run the
  first line of step 5.
- **`database ... could not be found`** or a binding to a database that
  does not exist: the configurations still name another account's ID. Run
  the last line of step 3.
- **The front page answers 503 "bd-web is being set up"**: the stand-in is
  still in place. Deploy `apps/web`.
- **The front page has no waves and `/health` has no `lastRun`**: no run
  has finished yet. Wait for the next quarter hour, or set
  `PROBE_TOKEN` and call `/__tick`.
- **`stored settings are invalid`** in a run's status: a setting is out of
  its range (`docs/settings.md`). Put the old value back in the desk.
