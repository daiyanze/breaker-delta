// Helper for 1-local-run-deletes-due.mjs.
// Criterion: "on every run, delete from the private database each subscriber
// that unsubscribed 30 or more days ago and each address still unconfirmed
// 48 hours or more after it was added" ... "It works in local mode", with the
// default periods (48 hours, 30 days).
//
// Real surface (harness.ts): local mode's pipeline, default settings. Rows
// are written into private.sqlite, the pipeline runs once, the table is read
// back:
// - deleted: unsubscribed exactly 30 days and 45 days before the run;
//   pending, added exactly 48 hours and 10 days before the run;
// - kept: unsubscribed 30 days less one minute before; pending, added 48
//   hours less one minute before.
// Then, for "every run": two more rows that are not yet due at the first run
// (unsubscribed 29 days 23 h before it, pending since 47 h before it) are
// gone after the next run two hours later, and the kept ones of the first run
// that are due by then too.
import { address, DAY, expectRows, HOUR, MINUTE, withLocal } from "./harness.ts";

await withLocal(async (local, start) => {
  const t1 = start + 2 * HOUR;
  const u30 = address("unsub-30d");
  const u45 = address("unsub-45d");
  const uYoung = address("unsub-30d-less-1min");
  const p48 = address("pending-48h");
  const p10d = address("pending-10d");
  const pYoung = address("pending-48h-less-1min");
  const uNext = address("unsub-due-next-run");
  const pNext = address("pending-due-next-run");
  local.add([
    {
      email: u30,
      status: "unsubscribed",
      addedAt: t1 - 90 * DAY,
      confirmedAt: t1 - 90 * DAY,
      unsubscribedAt: t1 - 30 * DAY,
    },
    {
      email: u45,
      status: "unsubscribed",
      addedAt: t1 - 90 * DAY,
      confirmedAt: t1 - 89 * DAY,
      unsubscribedAt: t1 - 45 * DAY,
    },
    {
      email: uYoung,
      status: "unsubscribed",
      addedAt: t1 - 90 * DAY,
      confirmedAt: t1 - 89 * DAY,
      unsubscribedAt: t1 - 30 * DAY + MINUTE,
    },
    { email: p48, status: "pending", addedAt: t1 - 48 * HOUR },
    { email: p10d, status: "pending", addedAt: t1 - 10 * DAY },
    { email: pYoung, status: "pending", addedAt: t1 - 48 * HOUR + MINUTE },
    {
      email: uNext,
      status: "unsubscribed",
      addedAt: t1 - 60 * DAY,
      confirmedAt: t1 - 60 * DAY,
      unsubscribedAt: t1 - 30 * DAY + HOUR,
    },
    { email: pNext, status: "pending", addedAt: t1 - 47 * HOUR },
  ]);
  await local.run(t1);
  expectRows(
    local,
    [
      [u30, "an address unsubscribed exactly 30 days before the run"],
      [u45, "an address unsubscribed 45 days before the run"],
      [p48, "an address unconfirmed exactly 48 hours after it was added"],
      [p10d, "an address unconfirmed 10 days after it was added"],
    ],
    [
      [uYoung, "an address unsubscribed 30 days less one minute before the run"],
      [pYoung, "an address unconfirmed 48 hours less one minute after it was added"],
      [uNext, "an address unsubscribed 29 days 23 hours before the run"],
      [pNext, "an address unconfirmed 47 hours after it was added"],
    ],
  );
  await local.run(t1 + 2 * HOUR);
  expectRows(
    local,
    [
      [uYoung, "at the next run, an address unsubscribed 30 days and 2 hours before it"],
      [pYoung, "at the next run, an address unconfirmed 50 hours after it was added"],
      [uNext, "at the next run, an address unsubscribed 30 days and 1 hour before it"],
      [pNext, "at the next run, an address unconfirmed 49 hours after it was added"],
    ],
    [],
  );
  return (
    "Local mode with default settings: a run deleted addresses unsubscribed 30+ days and unconfirmed " +
    "48+ hours, kept those one minute short, and the next run deleted them once they were due"
  );
});
