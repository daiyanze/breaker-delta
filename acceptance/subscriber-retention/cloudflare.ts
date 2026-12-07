// Helper for 5-cloudflare-deletes-due.mjs.
// Criterion: "It works ... on Cloudflare": the deletion on every run, from
// the Worker's private database (bd-private, the PRIVATE_DB binding).
//
// Real surface, short of Cloudflare itself (cf.ts): the Worker's cron
// handler (`scheduled` of apps/pipeline/src/cloudflare/worker.ts) with the
// production bindings (DB, BLOBS, PRIVATE_DB, SUBSCRIBE_SECRET, SITE_ORIGIN),
// D1 and R2 replaced by stand-ins over bun:sqlite and memory. Rows go into
// PRIVATE_DB; the cron fires; the run must finish (every step done) and:
// - deleted: unsubscribed 30 and 50 days before; unconfirmed 48 hours and
//   5 days after being added;
// - kept: a confirmed subscriber added 2 years ago; unsubscribed 29 days
//   before; unconfirmed for 47 hours.
import { address, DAY, fail, HOUR, withWorker } from "./cf.ts";

process.exit(
  await withWorker({ privateDb: true }, async (cf, start) => {
    const t = start + 2 * HOUR;
    const gone: [string, string][] = [];
    const kept: [string, string][] = [];
    const add = (
      list: [string, string][],
      what: string,
      row: Omit<Parameters<typeof cf.add>[0][0], "email">,
    ) => {
      const email = address(what.replace(/\W+/g, "-"));
      cf.add([{ email, ...row }]);
      list.push([email, what]);
    };
    add(gone, "unsubscribed 30 days before", {
      status: "unsubscribed",
      addedAt: t - 90 * DAY,
      confirmedAt: t - 90 * DAY,
      unsubscribedAt: t - 30 * DAY,
    });
    add(gone, "unsubscribed 50 days before", {
      status: "unsubscribed",
      addedAt: t - 90 * DAY,
      confirmedAt: t - 90 * DAY,
      unsubscribedAt: t - 50 * DAY,
    });
    add(gone, "unconfirmed 48 hours after it was added", {
      status: "pending",
      addedAt: t - 48 * HOUR,
    });
    add(gone, "unconfirmed 5 days after it was added", { status: "pending", addedAt: t - 5 * DAY });
    add(kept, "confirmed, added 2 years ago", {
      status: "confirmed",
      addedAt: t - 730 * DAY,
      confirmedAt: t - 730 * DAY,
    });
    add(kept, "unsubscribed 29 days before", {
      status: "unsubscribed",
      addedAt: t - 90 * DAY,
      confirmedAt: t - 90 * DAY,
      unsubscribedAt: t - 29 * DAY,
    });
    add(kept, "unconfirmed 47 hours after it was added", {
      status: "pending",
      addedAt: t - 47 * HOUR,
    });

    const tick = await cf.cron(t);
    if (!tick.started || tick.status !== "done")
      fail(`the cron's run did not finish: ${JSON.stringify(tick)}`);
    const bad = cf.steps(tick.slot).filter((s) => s.status !== "done");
    if (bad.length > 0)
      fail(`steps not done: ${bad.map((s) => `${s.step} ${s.error}`).join("; ")}`);
    const wrong = [
      ...gone.filter(([e]) => cf.has(e)).map(([, w]) => `still there: ${w}`),
      ...kept.filter(([e]) => !cf.has(e)).map(([, w]) => `deleted: ${w}`),
    ];
    if (wrong.length > 0) fail(`after the Worker's cron run on PRIVATE_DB: ${wrong.join("; ")}`);
    return (
      "The Worker's cron run deleted from PRIVATE_DB the addresses unsubscribed 30+ days and unconfirmed " +
      "48+ hours, and kept the confirmed, 29-day and 47-hour ones"
    );
  }),
);
