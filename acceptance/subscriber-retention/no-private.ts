// Helper for 6-no-private-db-does-nothing.mjs.
// Criterion: "... and does nothing where there is no private database."
//
// Real surface, short of Cloudflare itself (cf.ts): the Worker's cron
// handler twice, each on fresh stand-in bindings.
// 1. As a preview: no PRIVATE_DB bound. The cron's run must finish with
//    every step done and no step error: the deletion neither fails the run
//    nor stops a later step.
// 2. So that 1 cannot pass with no deletion in the run at all: the same
//    Worker with PRIVATE_DB bound deletes an address unsubscribed 40 days
//    before and one unconfirmed for 3 days, and keeps a confirmed one.
import { address, DAY, fail, HOUR, withWorker } from "./cf.ts";

const without = await withWorker({ privateDb: false, quiet: true }, async (cf, start) => {
  const tick = await cf.cron(start + 2 * HOUR);
  if (!tick.started || tick.status !== "done")
    fail(`with no PRIVATE_DB the cron's run did not finish: ${JSON.stringify(tick)}`);
  const steps = cf.steps(tick.slot);
  const bad = steps.filter((s) => s.status !== "done" || s.error !== null);
  if (bad.length > 0)
    fail(
      `with no PRIVATE_DB, steps not done: ${bad.map((s) => `${s.step} ${s.error}`).join("; ")}`,
    );
  return `no PRIVATE_DB: the run finished, ${steps.length} steps done`;
});
if (without !== 0) process.exit(1);

process.exit(
  await withWorker({ privateDb: true }, async (cf, start) => {
    const t = start + 2 * HOUR;
    const unsub = address("unsub-40d");
    const pending = address("pending-3d");
    const confirmed = address("confirmed");
    cf.add([
      {
        email: unsub,
        status: "unsubscribed",
        addedAt: t - 90 * DAY,
        confirmedAt: t - 90 * DAY,
        unsubscribedAt: t - 40 * DAY,
      },
      { email: pending, status: "pending", addedAt: t - 3 * DAY },
      { email: confirmed, status: "confirmed", addedAt: t - 90 * DAY, confirmedAt: t - 90 * DAY },
    ]);
    const tick = await cf.cron(t);
    if (!tick.started || tick.status !== "done")
      fail(`the cron's run did not finish: ${JSON.stringify(tick)}`);
    const wrong = [
      ...(cf.has(unsub) ? ["still there: unsubscribed 40 days before"] : []),
      ...(cf.has(pending) ? ["still there: unconfirmed for 3 days"] : []),
      ...(cf.has(confirmed) ? [] : ["deleted: a confirmed subscriber"]),
    ];
    if (wrong.length > 0) fail(`with PRIVATE_DB bound, the same Worker's run: ${wrong.join("; ")}`);
    return (
      "With no PRIVATE_DB the Worker's cron run finished with every step done; with PRIVATE_DB bound " +
      "the same run deleted the due addresses and kept the confirmed one"
    );
  }),
);
