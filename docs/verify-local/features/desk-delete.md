# Delete topics never summarized from the desk

**What it is.** The desk's Topics tab (#460): a found topic that may be
deleted offers "Delete", and the section "Delete topics never summarized"
finds deletable topics by a filter (quiet days `dq`, kind `dk`: `both`,
`echo` never a wave, `wave` formed with no summary; source group `dg`).
Picking posts to `/admin/tab/delete`: `step=preview` writes nothing and
shows what goes; `step=send` deletes through the pipeline
(`DeskActions.deleteTopics`, `apps/pipeline/src/core/desk-delete.ts`),
which writes a `topics_deleted` row in `desk_audit` in the same batch.
What may be deleted is `apps/pipeline/src/core/purge.ts`.

**How to reach it.** `bun scripts/verify-local.ts get "/admin?tab=topics&dq=1&dk=both"`
from this machine. Post with `curl` to the site URL `up` printed, with an
`Origin` equal to that URL.

**Correct looks like:**

- The filter lists matching topics, all ticked, longest quiet first, with
  the totals.
- `step=preview`: 200, "This cannot be undone", the counts; no row changes.
- `step=send`: 303 to `/admin?tab=topics&...&done=deleted&n=..&e=..&more=..`,
  which says "Deleted N topics and M echoes"; the topics, their echoes,
  `echo_metrics`, `wave_points` and `topic_aliases` are gone; one
  `topics_deleted` audit row.
- While a run holds its lease: 409, "A run is in progress", nothing gone.

**Check it:**

```sh
bun scripts/verify-local.ts up
bun scripts/verify-local.ts get "/admin?tab=topics&dq=1&dk=echo"
SITE=http://127.0.0.1:<site port>
curl -si -X POST "$SITE/admin/tab/delete" -H "Origin: $SITE" \
  --data-urlencode dq=1 --data-urlencode dk=echo --data-urlencode pick=all \
  --data-urlencode step=send
bun scripts/verify-local.ts sql "SELECT action, json_extract(detail,'$.echoes') FROM desk_audit"
bun scripts/verify-local.ts down
```
