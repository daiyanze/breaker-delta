---
title: Settings.
summary: Every setting an instance has, its default, and what it changes.
updated: 2026-12-11
group: operating
order: 22
---

## How settings work

Settings are changed in the desk's Settings tab and apply from the next
run; every change is kept in the history. Each has a range, and the desk
refuses a value outside it. A new installation starts with the defaults
below. Upgrading never changes a value already stored, even when a new
version ships a different default.

Keys, passwords and the desk's sign-in method are not settings: they are
set where the instance runs, so that no desk editor can change them. See
[Running](running.md) and [Deploying to Cloudflare](cloudflare.md).

## Runs

- `runIntervalMinutes` (default `60`): minutes between runs, at least 15.
- `waveAlgorithm` (default `radar`): which rules decide the board. `radar`: `@breakerdelta/radar`'s event model decides states, scores, rank and the mail (ADR 0038). `v2`: the site's earlier topic rules, with radar's event model computed beside them in shadow; removed in the next release.
- `radarParams` (default `{}`): radar parameter names and values that override radar's defaults, for example `{ "ebbHours": 72 }`. A name radar does not know stops the run's compute step with radar's message.
- `stepMaxAttempts` (default `3`): tries of a step before the run is left
  failed.
- `runLeaseMinutes` (default `30`): how long a run cut short holds its slot
  before another may carry it on.
- `fetchTimeoutSeconds` (default `20`): the time allowed for one source
  address, or one page in the enrich step.
- `fetchRetries` (default `2`): retries after a network error, a 429 or a
  5xx.
- `fetchRetryDelaySeconds` (default `2`): the wait before the first retry,
  doubled before each next one.
- `keywordsInclude` (default empty): when set, only echoes whose titles
  match one of these words are kept.
- `keywordsExclude` (default empty): echoes whose titles match one of these
  words are dropped.
- `topicCategories` (default `models, agents, developer-tools, open-source, research, infrastructure-chips, security, policy-business`):
  the categories the assign model may give a new topic.
  The same call also says whether each echo is within the site's scope; an
  echo it finds plainly unrelated never counts toward forming a wave.
- `groupRoles` (default: `wikipedia`, `mastodon`, `stackexchange` and
  `app_store` are `signal`, `google_news` is `relay`): a fetch group's role.
  A `signal` group's echoes add heat but never form a wave or keep one up;
  `relay` counts like the rest for now.
- `staleHours` (default `48`): an echo its source dated more than this many
  hours before it was first seen adds heat but never forms a wave or keeps
  one up. `0` turns it off.

## Waves and height

- `waveThreshold` (default `3`): independent sources a topic needs to
  become a wave.
- `attentionThreshold` (default `55`): the attention score, 0 to 100, a
  topic also needs to become a wave. A model reads the topic's echoes and
  gives its content type and five axes (significance, novelty,
  credibility, resonance, actionability); code weighs them into the score.
  `0` turns the gate off.
- `attentionBand` (default `12`): a first score this close to
  `attentionThreshold` gets a second vote, and the two are averaged.
- `attentionWeights` (default: one row per content type, as AIHOT weighs
  them): how much each axis counts for each content type. Each row adds up
  to 10.
- `attentionPerRun` (default `20`): the most attention calls in one run;
  the other topics wait for the next.
- `attentionEchoes` (default `12`): the earliest echoes of a topic the
  scorer reads.
- `earlyThreshold` (default `70`): a topic not yet a wave is an early
  signal when its attention score is at least this. `0` turns early
  signals off.
- `earlyScoresPerRun` (default `20`): the most attention calls a run
  spends on early candidates.
- `earlyGroups` (default `official_blogs, gh_releases, openrouter`): groups
  whose echo makes a topic an early candidate by itself.
- `earlyHeatPercentile` (default `80`): an echo at or above this
  percentile of its group's recent attention makes a topic an early
  candidate.
- `mediaGroups` (default `tech_media, google_news`): the groups that stand
  for "the media had it", for a wave's lead time.
- `earlyShown` (default `5`): how many early signals the waves page and the
  morning email show at most, highest score first. `0` shows none.
- `halfLifeHours` (default `24`): hours for an echo's weight to halve.
- `heightScale` (default `10`): multiplies every height.
- `sourceBonus` (default `0.5`): extra weight per independent source after
  the first.
- `maxEchoesPerGroup` (default `0`): per source group, only this many of
  its highest echo scores count; 0 counts all.
- `heatNormalisation` (default `group`): `group` divides each echo's
  attention by what is usual in its group, so a busy source does not
  outweigh a quiet one.
- `heatReferencePercentile` (default `90`): under `group`, the percentile
  of a group's recent attention taken as usual.
- `heightPerParticipant` (default `true`): each participant (a publisher,
  company or community) counts only its best echo in a wave's height, so
  one outlet posting many times does not lift it. `false`: every echo
  counts.
- `roleWeights` (default `editorial: 1, relay: 0.6, signal: 0.3`): what an
  echo weighs in the height by its group's role (`groupRoles`).
- `calmAfterDays` (default `4`): days without a new echo after which a wave
  goes flat. Echoes from `signal` groups do not count.
- `momentumHours` (default `6`): the window in which new participants are
  counted.
- `risingNewParticipants` (default `2`): a wave is rising when this many
  new participants joined it within `momentumHours`.
- `risingPercent24h` (default `50`): the rise over 24 hours, in percent,
  that the morning email calls rising or falling.

## Grouping and summaries

- `assignProviders` (default: the default chains): the model chain that
  groups echoes into topics. See [Models](models.md).
- `summarizeProviders` (default: the default chains): the model chain that
  writes summaries.
- `queueFallbackMinutes` (default `30`): with the job queue first in the
  summary or assign chain, a job not answered in this time goes to the
  rest of that chain.
- `modelTimeoutSeconds` (default `60`): seconds one model call may take
  before the chain moves on to its next provider. Raise it for a slow
  local model. 10 to 300.
- `assignBatchSize` (default `20`): new echoes per grouping call.
- `assignShortlistSize` (default `30`): existing topics offered per
  grouping call.
- `assignActivityDays` (default `7`): a topic quiet for longer is not
  offered, and a returning story starts a new topic.
- `summariesPerRun` (default `3`): summaries written per run at most.
- `rewriteAfterNewEchoes` (default `5`): new echoes after which a wave's
  summary is written again.
- `enrichPagesPerTopic` (default `3`): source pages read for one summary;
  0 reads none and writes from titles only.
- `enrichPagesPerRun` (default `9`): source pages read per run at most.
  Keep it at least twice `summariesPerRun`; the desk warns when it is
  lower.
- `firstSummaryWaitHours` (default `3`): how long a new wave's first
  summary waits when the run's page budget ran out before any of its
  source pages was read; after that it is written from titles only. 0
  never waits.
- `enrichPageMaxChars` (default `4000`): characters of a page's text
  passed to the model.
- `enrichPageMaxKB` (default `1024`): kilobytes of a page downloaded at
  most.
- `factGateFirstHandSources` (default `2`): first-hand sources a high-risk
  summary needs not to be labelled unverified.
- `languages` (default `en, zh, ja`): the site's languages, and the
  languages summaries are written in.

## The site

- `siteName` (default `Breaker Delta`): the name in page titles and the
  masthead.
- `timeZone` (default `Asia/Tokyo`): day boundaries, times on the site and
  the mail's send time.
- `editionDays` (default `7`): days of editions the site offers, today
  included.
- `tideMinWaves` (default `2`): new waves in a day below which the tide
  table page draws no chart for today.
- `indexShown` (default `10`): the least waves the front page shows. Its
  tiles always hold the first ten, so only a value above 10 adds rows to
  "More waves"; the waves page lists the whole ranking.
- `indexFillRows` (default `30`): the most waves the front page shows: the
  first ten as tiles, the rest in "More waves". `0` never shows more than
  `indexShown`.
- `newsImages` (default `false`): news images. The publisher's own preview
  image, loaded from the publisher, on the topic page and its
  clippings (the front page's tiles show none yet); with none, a picture of the
  sea. Turning it on is the operator's call: read ADR 0031 first.
- `newsImagesOffGroups` (default empty): fetch groups whose images are
  never used.
- `newsImageChecksPerRun` (default `50`): image addresses checked per run
  before they are kept; `0` checks none.
- `trendRuns` (default `8`): runs shown in a wave's trend line.
- `relatedWaves` (default `3`): waves in a topic page's "Also up right
  now".
- `feedLimit` (default `100`): items per page of search results.
- `recentScans` (default `48`): scans shown on a source's page.
- `failingAfterMissed` (default `3`): missed scans in a row after which a
  source shows as failing; fewer show it as late.
- `apiRateLimit` (default `60`): requests one client may make to
  `/api/v1` a minute; search has its own budget of the same size.
- `siteCacheSeconds` (default `60`): seconds a page stays cached in the
  site between purges; 0 caches nothing.
- `siteSharedCacheSeconds` (default `3600`): on Cloudflare, seconds a page
  may stay in the shared cache in front of the site; each run purges it.
- `canonicalOrigin` (default empty): the site's one public address, used
  for share cards when it can be reached at more than one. Search engines
  index the site at this address only, and every page names its address
  here as canonical; empty, no page is indexed. It is also the contact
  address in the user agent sent to sources; empty, the project's
  repository.
- `sisterBeats` (default empty): other Breaker Delta sites to list in the
  masthead and footer.
- `beatsDirectory` (default empty): a page that lists every beat, linked
  beside them.
- `docsUrl` (default empty): the docs the footer links to. Empty, the
  footer has no docs link.
- `sourceRepository` (default `https://github.com/daiyanze/breakerdelta`): where the
  footer's "GitHub" link goes. If you run changed code, point it at your
  fork. Empty, the footer has no such link.
- `socialX` (default empty): the account on X the footer's "Follow" column
  links to, as a full address such as `https://x.com/yourname`. Empty, the
  footer has no such column.
- `privacyEmail` (default empty): the address the privacy page gives for
  deleting or copying a reader's data. Empty, the page names no address.
- `correctionsEmail` (default empty): the address the terms page gives for
  reporting a wrong summary. Empty, the page names no address.

## Mail

- `mailDelivery` (default `off`): `smtp`, `cloudflare` or `off`. Off, or a
  method whose credentials are missing, sends nothing and stores no new
  address.
- `mailFromAddress` (default empty): the sender's address. Empty, the
  subscribe form stays hidden.
- `mailFromName` (default empty): the sender's name; empty uses
  `siteName`.
- `mailReplyTo` (default empty): where replies go; empty, to the sender.
- `mailSendTime` (default `08:00`): when the morning edition goes out, in
  `timeZone`.
- `mailWeeklyDay` (default `1`): the weekday of the weekly edition, 0
  Sunday to 6 Saturday.
- `weeklyMailWaves` (default `7`): how many of the week's tallest waves
  the weekly edition lists. 1 to 20.
- `mailBatchSize` (default `50`): messages sent over one connection.
- `mailMaxAttempts` (default `3`): tries per message.
- `mailSendingLeaseMinutes` (default `15`): how long a message being sent
  is left alone by another send.
- `mailBouncesToStop` (default `3`): bounces in a row after which an
  address gets no more mail.
- `mailAddLimit` (default `200`): addresses one "Add people by hand"
  takes.
- `subscribeLimitPerHour` (default `10`): subscribe posts one client may
  make an hour.
- `subscribeMinFillSeconds` (default `2`): a subscribe post sent sooner
  after its page loaded is taken for a bot's; 0 turns the check off.
- `pendingDeleteHours` (default `48`): hours after which an address never
  confirmed is deleted. The confirmation link works for the same hours,
  and the email and the site's pages say so.
- `unsubscribedDeleteDays` (default `30`): days after unsubscribing that an
  address is deleted.

## Data kept

- `echoRetentionDays` (default `30`): days after its last sighting that an
  echo of a topic that never became a wave is removed.
- `rawRetentionDays` (default `30`): days a scan's raw responses are kept.
- `runLogRetentionDays` (default `90`): days run logs are kept.

## The desk and alerts

- `deskSignInTries` (default `5`): wrong passwords that pause password
  sign-in.
- `deskSignInPauseMinutes` (default `15`): how long the pause lasts.
- `deskSessionHours` (default `12`): how long a sign-in lasts.
- `deskDeleteTopicsMax` (default `500`): topics one desk deletion takes.
- `deskSlotRetriesPerHour` (default `3`): "Retry this slot" uses an hour.
- `reportWindowDays` (default `7`): days the run report covers.
- `alertMissedRuns` (default `2`): run intervals with no run after which
  there is an alert.
- `alertQueueMissMin` (default `4`): with the job queue first in the
  summary or assign chain, the fewest jobs ended in a day before more than half of
  them missing raises an alert.

## Visit counters

All are off by default. Umami and Plausible set no cookies; Google
Analytics does, so the site asks readers first.

- `umamiEnabled` (default `false`): counts visits with Umami.
- `umamiWebsiteId` (default empty): the Umami website ID.
- `umamiScriptUrl` (default empty): the `script.js` of an Umami you run
  yourself. Empty, Umami Cloud's. The pages allow its address while Umami
  counts.
- `plausibleEnabled` (default `false`): counts visits with Plausible.
- `plausibleDomain` (default empty): the domain registered at Plausible.
- `plausibleScriptUrl` (default empty): the script of a Plausible you run
  yourself. Empty, plausible.io's.
- `googleAnalyticsEnabled` (default `false`): counts visits with Google
  Analytics.
- `googleAnalyticsId` (default empty): the measurement ID, `G-` and
  letters or digits.
