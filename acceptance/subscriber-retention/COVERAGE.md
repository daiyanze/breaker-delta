# Coverage: subscriber-retention

Checks 1 to 4 run local mode's pipeline in this process (`startPipeline`,
fixture sources, fake model) with a clock the check moves, write
subscribers into `private.sqlite`, start a run, and read the table back.
Checks 5 and 6 run the Worker's cron handler (`scheduled` of
`apps/pipeline/src/cloudflare/worker.ts`) on D1 and R2 stand-ins over
bun:sqlite and memory (`cf.ts`).

Checks: 1 a local run deletes what is due at the default periods (30 days,
48 hours, both inclusive) and the next run deletes what became due;
2 confirmed subscribers of every kind are kept by runs that do delete;
3 the two periods are settings (defaults 48 and 30) and a change at the
desk decides the next run; 4 the run's record holds the deletions as counts
and no address reaches run_steps, the log, /__report or a data file outside
the private database; 5 the Worker's cron run deletes from PRIVATE_DB;
6 with no PRIVATE_DB the Worker's run finishes with every step done.

- not covered: The privacy page (/privacy, #150) says: 'Your email address stays until you unsubscribe. After that it is deleted within 30 days. An address that was never confirmed is deleted after 48 hours.' (The page's words are the reason for the request, not a change to it; no check reads the page.)
- not verified: It works in local mode and on Cloudflare, and does nothing where there is no private database. (Local mode is run for real by checks 1 to 4. The Cloudflare part, checks 5 and 6, runs the Worker's own cron handler and bindings, but on D1 and R2 stand-ins under Bun, not workerd, real D1 or a deployed `bd-private`.)
- not verified: Its record of a run gives counts only, never an address. (Check 4 reads local mode's run_steps, log, /__report and data files; on Cloudflare the Worker's logs are not read.)
