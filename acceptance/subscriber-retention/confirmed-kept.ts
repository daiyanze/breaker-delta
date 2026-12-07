// Helper for 2-confirmed-never-deleted.mjs.
// Criterion: "Confirmed subscribers are never deleted by it."
//
// Real surface (harness.ts): local mode's pipeline, default settings. Into
// private.sqlite go confirmed subscribers of every kind, all far older than
// both periods: added by the form 3 years ago; added by an editor at the
// desk; one whose sending stopped after bounces a year ago; one that
// unsubscribed 200 days ago and later subscribed again (status confirmed, an
// old unsubscribed time); and one confirmed 47 days after it was added. Two
// runs a day apart leave every one of them in the table. So the check cannot
// pass with no deletion at all, the same runs must delete an address
// unsubscribed 31 days before and one unconfirmed for 3 days.
import { address, DAY, expectRows, HOUR, withLocal } from "./harness.ts";

await withLocal(async (local, start) => {
  const t1 = start + 2 * HOUR;
  const kept: [string, string][] = [];
  const rows = [
    [
      "form-3y",
      "a confirmed address added by the form 3 years ago",
      { addedAt: t1 - 1100 * DAY, confirmedAt: t1 - 1100 * DAY },
    ],
    [
      "desk",
      "a confirmed address an editor added at the desk 2 years ago",
      { addedAt: t1 - 730 * DAY, confirmedAt: t1 - 730 * DAY, addedVia: "desk" as const },
    ],
    [
      "stopped",
      "a confirmed address whose sending stopped after bounces a year ago",
      {
        addedAt: t1 - 800 * DAY,
        confirmedAt: t1 - 800 * DAY,
        stoppedAt: t1 - 365 * DAY,
        bounces: 5,
      },
    ],
    [
      "back",
      "a confirmed address that unsubscribed 200 days ago and came back",
      { addedAt: t1 - 400 * DAY, confirmedAt: t1 - 150 * DAY, unsubscribedAt: t1 - 200 * DAY },
    ],
    [
      "late",
      "an address confirmed 47 days after it was added",
      { addedAt: t1 - 100 * DAY, confirmedAt: t1 - 53 * DAY },
    ],
  ] as const;
  for (const [tag, what, times] of rows) {
    const email = address(`confirmed-${tag}`);
    local.add([{ email, status: "confirmed", ...times }]);
    kept.push([email, what]);
  }
  const unsub = address("unsub-31d");
  const pending = address("pending-3d");
  local.add([
    {
      email: unsub,
      status: "unsubscribed",
      addedAt: t1 - 90 * DAY,
      confirmedAt: t1 - 90 * DAY,
      unsubscribedAt: t1 - 31 * DAY,
    },
    { email: pending, status: "pending", addedAt: t1 - 3 * DAY },
  ]);
  await local.run(t1);
  await local.run(t1 + 25 * HOUR);
  expectRows(
    local,
    [
      [unsub, "an address unsubscribed 31 days before the runs"],
      [pending, "an address unconfirmed for 3 days"],
    ],
    kept,
  );
  return (
    "Two local runs that deleted a 31-day unsubscribed and a 3-day unconfirmed address kept all five " +
    "confirmed subscribers (form, desk, stopped by bounces, came back after unsubscribing, confirmed late)"
  );
});
