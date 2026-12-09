# Retry the latest slot from the desk

**What it is.** The Scans tab's "Retry this slot" (#453, ADR 0018
amendment) repairs the latest run at once instead of waiting for the next
tick: the pipeline fetches again only the groups that slot did not answer
(`scan_results.ok = 0`, the tab's "Did not answer" list), adds what they
return to the slot's raw responses, and runs every step after scan again.
A group fetched in part (a bundle with one dead feed) counts as fetched and
is left alone. The button shows on the latest run only, not while a runner
holds it, and not while a retry of it is pending. The desk only marks the
retry; the pipeline's next tick runs it (locally the desk starts one at
once). The run stays done while it runs, so the site keeps the slot.

**How to reach it.** `/admin?tab=scans` on the site `up` started. The form
posts `slot` to `/admin/tab/retry`.

**Correct looks like:**

- A done run whose groups all answered: 303 to
  `/admin?tab=scans&done=retry-nothing`, "nothing to retry. Nothing was
  fetched.", no `retry_slot` row, nothing run.
- A run that missed groups: 303 to `/admin?tab=scans&done=retry&g=<n>`,
  "Retry asked for: <n> groups to fetch again.", one `retry_slot` row in
  `desk_audit` with the editor and `{"slot", "groups", "request"}`. Then `instance.log`
  has `[pipeline] tick {...,"retried":true,"status":"done"}`,
  only the missed groups were fetched, `runs.retries` is 1 with
  `retried_by` and `retried_at`, every step in `run_steps` is done again,
  and the tab says "Retries: 1. Last by <editor>, <time>." The echo count
  does not grow from running the later steps again on the same data.
- A retry whose later step fails leaves the run done and the tab says "The
  last retry failed at step <step>."
- An older slot: 404, "Only the latest scan can be retried." A slot a
  runner holds, or whose retry is pending: 409. More than `deskSlotRetriesPerHour` (3) in an hour:
  429 with the time the next can start.

**Check it.** Fixture sources always answer, so a missed group is made by
hand in the instance's own database, standing in for a fetch failure:

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts get "/admin?tab=scans"
SITE=http://127.0.0.1:<site port>; SLOT=<the latest slot>
curl -si -X POST "$SITE/admin/tab/retry" -H "Origin: $SITE" --data-urlencode slot=$SLOT
# make one group "not answer", in .verify/<run>/data/content.db:
#   UPDATE scan_results SET ok = 0, error = 'simulated' WHERE slot = '<slot>' AND group_id = '<id>'
curl -si -X POST "$SITE/admin/tab/retry" -H "Origin: $SITE" --data-urlencode slot=$SLOT
bun scripts/verify-local.ts sql "SELECT slot, status, retries, retried_by FROM runs"
bun scripts/verify-local.ts sql "SELECT group_id, ok, error FROM scan_results WHERE group_id = '<id>'"
bun scripts/verify-local.ts sql "SELECT editor, action, detail FROM desk_audit WHERE action = 'retry_slot'"
bun scripts/verify-local.ts down
```

**Edges.** The guards (latest only, a held lease, the hourly limit) and a
group that still fails are driven by `apps/pipeline/test/retry.test.ts`;
the form, its notices and refusals by `apps/web/test/desk-tabs.test.ts`;
a retry in the local server by `apps/pipeline/test/local-server.test.ts`.
On Cloudflare the next cron tick (every 15 minutes) runs the retry; that
path is not driven here.
