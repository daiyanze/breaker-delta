// Helper for 4-unconfirmed-no-edition.mjs.
// Criterion: "Unconfirmed addresses receive no digest." With the left-open
// part of the review of #429: "no reader can be confirmed through the site
// and no edition reaches a new reader."
//
// Real surface (harness.ts): on day 0 at 07:00 Tokyo two new readers post
// the form and each gets a confirmation email. One opens its link; the
// other never does. The pipeline then runs at 08:30 (the default send time
// is 08:00, Asia/Tokyo) and at 09:30, and again the next day at 08:30:
// - the reader who confirmed through the emailed link gets the morning
//   edition (a message with an unsubscribe link and no confirm link) on
//   day 0 and on day 1;
// - the reader who did not confirm gets no message at all in those runs.
import {
  aTuesday,
  dayAt,
  fail,
  isConfirmLink,
  links,
  subscribeAndMail,
  withLocal,
} from "./harness.ts";
import { address } from "./smtp.ts";

const day = aTuesday();
await withLocal(dayAt(day, 0, 7, 0), async (local) => {
  const confirmed = address("yes");
  const pending = address("no");
  const mailYes = await subscribeAndMail(local, confirmed);
  await subscribeAndMail(local, pending);
  await local.open(local.confirmLink(mailYes));
  if (local.row(confirmed)?.status !== "confirmed")
    fail("the emailed confirm link did not confirm the address");

  const windows = [
    [dayAt(day, 0, 8, 30), "d0-0830"],
    [dayAt(day, 0, 9, 30), "d0-0930"],
    [dayAt(day, 1, 8, 30), "d1-0830"],
  ] as const;
  for (const [ms, label] of windows) await local.tick(ms, label);

  const edition = (m: { data: string }) => {
    const all = links(m.data);
    return !all.some(isConfirmLink) && all.some((u) => /\/unsubscribe/.test(u.pathname));
  };
  for (const d of ["d0", "d1"]) {
    const got = windows
      .filter(([, l]) => l.startsWith(d))
      .flatMap(([, l]) => local.messagesTo(confirmed, l))
      .filter(edition);
    if (got.length !== 1)
      fail(
        `the reader confirmed through the emailed link got ${got.length} morning editions on ${d}, not 1`,
      );
  }
  for (const [, label] of windows) {
    const n = local.messagesTo(pending, label).length;
    if (n > 0) fail(`the unconfirmed address got ${n} messages in the run ${label}`);
  }
  return (
    "A reader confirmed through the emailed link got the morning edition on day 0 and day 1; " +
    "an address that never opened its link got nothing in those runs"
  );
});
