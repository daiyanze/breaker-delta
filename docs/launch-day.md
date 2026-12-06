# Launch-day plan

One page for the day the site goes public (M6-07, #102). The owner is
the default for every role below. The owner's review of this page sets
the names and times; until then they are the agent's proposal.

## Alert channel

- **Where alerts go:** GitHub issues on this repository, which reach the
  owner by GitHub's email notifications. The weekly self-check
  (`.github/workflows/self-check.yml`) opens its report there once
  `REPORT_TOKEN` is set as a repository secret (security review,
  finding 12). Automatic alerts (#84) are not built yet, so on launch day
  the owner also watches the two places below.
- **What to watch:** the Cloudflare dashboard's Workers logs for
  `bd-web` and `bd-pipeline` (observability is on in each
  `wrangler.jsonc`), and the desk's Scans tab, `/admin?tab=scans`, which
  shows each hourly run and any source that failed.
- **Who raises one:** anyone who sees a wrong summary, a failed run or a
  page error opens an issue, or tells the owner directly.

## Withdrawal procedure

A summary that is wrong is corrected or retracted from the desk, never
edited in place (invariant 4). Retracting stops showing it at once.

1. Sign in to the desk at `/admin` and open the Corrections tab,
   `/admin?tab=corrections`.
2. Find the topic and pick the summary version to withdraw.
3. Under Action, choose Retract (stop showing the summary). For a smaller
   mistake, choose Correct instead and write the note readers will see.
4. Write the public note: what was wrong, in one or two sentences.
5. Publish. The cache clears at once and the Changes page gets a line.
   Every desk action is in the audit log.
6. Open an issue with the topic's link and what went wrong, so the cause
   is fixed and can become a lesson in `docs/lessons.md`.

If the whole site has to come down, the owner rolls back the last deploy
in the Cloudflare dashboard. The agent never approves or rolls back a
production deploy.

## Comments

- **Who answers:** the owner is the default responder on the launch post
  and in GitHub issues. Nobody else answers for the
  project until the owner names them here.
- **When:** in launch-day hours, 09:00 to 21:00 JST, the owner reads new
  comments at least every 2 hours. Outside those hours, the target is
  within 24 hours.
- **What first:** a report that a summary is wrong comes before anything
  else, and goes through the withdrawal procedure above. A security report
  is moved to a private channel and not discussed in public. Questions
  about how the site works link to the About page and the README.
- **The agent:** it drafts replies and opens issues for bugs, but posts
  nothing in the owner's name without the owner's yes.
