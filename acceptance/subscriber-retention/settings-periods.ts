// Helper for 3-periods-from-settings.mjs.
// Criterion: "The periods come from settings with defaults 48 hours and 30
// days (invariant 9)."
//
// - The settings schema (@bd/contracts) has one setting for each period:
//   default 48, named for hours and unconfirmed/pending; default 30, named
//   for days and unsubscribed (harness.ts `periodKeys`). Their effect at the
//   defaults is check 1's.
// - Real surface: an editor changes both at the desk (local mode's
//   `desk.changeSettings`, as the Settings tab saves), and the next run
//   follows the new values:
//   72 hours and 60 days: unconfirmed 50 h and unsubscribed 40 days are
//   kept (the defaults would delete them); unconfirmed 73 h and
//   unsubscribed 61 days are deleted.
//   Then 24 hours and 7 days: unconfirmed 25 h and unsubscribed 8 days are
//   deleted (the defaults would keep them); 23 h and 6 days are kept.
import { address, DAY, expectRows, HOUR, periodKeys, withLocal } from "./harness.ts";

await withLocal(async (local, start) => {
  const { unconfirmedHours: h, unsubscribedDays: d } = periodKeys();

  await local.setSettings({ [h]: 72, [d]: 60 });
  const t1 = start + 2 * HOUR;
  const p50 = address("pending-50h");
  const p73 = address("pending-73h");
  const u40 = address("unsub-40d");
  const u61 = address("unsub-61d");
  local.add([
    { email: p50, status: "pending", addedAt: t1 - 50 * HOUR },
    { email: p73, status: "pending", addedAt: t1 - 73 * HOUR },
    {
      email: u40,
      status: "unsubscribed",
      addedAt: t1 - 100 * DAY,
      confirmedAt: t1 - 100 * DAY,
      unsubscribedAt: t1 - 40 * DAY,
    },
    {
      email: u61,
      status: "unsubscribed",
      addedAt: t1 - 100 * DAY,
      confirmedAt: t1 - 100 * DAY,
      unsubscribedAt: t1 - 61 * DAY,
    },
  ]);
  await local.run(t1);
  expectRows(
    local,
    [
      [p73, `with ${h}=72, an address unconfirmed 73 hours after it was added`],
      [u61, `with ${d}=60, an address unsubscribed 61 days before`],
    ],
    [
      [p50, `with ${h}=72, an address unconfirmed 50 hours after it was added`],
      [u40, `with ${d}=60, an address unsubscribed 40 days before`],
    ],
  );

  await local.setSettings({ [h]: 24, [d]: 7 });
  const t2 = t1 + 3 * HOUR;
  const p23 = address("pending-23h");
  const p25 = address("pending-25h");
  const u6 = address("unsub-6d");
  const u8 = address("unsub-8d");
  local.add([
    { email: p23, status: "pending", addedAt: t2 - 23 * HOUR },
    { email: p25, status: "pending", addedAt: t2 - 25 * HOUR },
    {
      email: u6,
      status: "unsubscribed",
      addedAt: t2 - 20 * DAY,
      confirmedAt: t2 - 20 * DAY,
      unsubscribedAt: t2 - 6 * DAY,
    },
    {
      email: u8,
      status: "unsubscribed",
      addedAt: t2 - 20 * DAY,
      confirmedAt: t2 - 20 * DAY,
      unsubscribedAt: t2 - 8 * DAY,
    },
  ]);
  await local.run(t2);
  expectRows(
    local,
    [
      [p25, `with ${h}=24, an address unconfirmed 25 hours after it was added`],
      [u8, `with ${d}=7, an address unsubscribed 8 days before`],
    ],
    [
      [p23, `with ${h}=24, an address unconfirmed 23 hours after it was added`],
      [u6, `with ${d}=7, an address unsubscribed 6 days before`],
    ],
  );
  return (
    `Settings ${h} (default 48) and ${d} (default 30), changed at the desk to 72/60 and then 24/7, ` +
    "decided which addresses the next local run deleted and which it kept"
  );
});
