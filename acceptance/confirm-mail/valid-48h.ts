// Helper for 2-emailed-link-valid-48-hours.mjs.
// Criterion: "double opt-in (the confirmation link is valid for 48 hours)",
// for the link a reader actually gets by email.
//
// Real surface (harness.ts): two readers post the form; each gets a
// confirmation email. The clock then moves:
// - the first reader opens the emailed link 47 hours after posting: the
//   address becomes confirmed and the confirmed page shows;
// - the second opens theirs 49 hours after posting: the address stays
//   pending, and the page is the expired page (its "send again" button, a
//   form to /confirm/again), not the confirmed one.
import {
  aTuesday,
  dayAt,
  fail,
  forms,
  formTo,
  HOUR,
  now,
  setNow,
  subscribeAndMail,
  withLocal,
} from "./harness.ts";
import { address } from "./smtp.ts";

await withLocal(dayAt(aTuesday(), 0, 7, 0), async (local) => {
  const early = address("h47");
  const late = address("h49");
  const mailEarly = await subscribeAndMail(local, early);
  const postedEarly = now();
  const mailLate = await subscribeAndMail(local, late);
  const postedLate = now();
  const linkEarly = local.confirmLink(mailEarly);
  const linkLate = local.confirmLink(mailLate);

  setNow(postedEarly + 47 * HOUR);
  const good = await local.open(linkEarly);
  if (good.status !== 200)
    fail(`an emailed link opened after 47 h answered ${good.status}, not 200`);
  if (local.row(early)?.status !== "confirmed")
    fail("an emailed link opened after 47 h did not confirm the address");
  if (!formTo(await forms(good.html), "/subscription/weekly"))
    fail("an emailed link opened after 47 h does not show the confirmed page");

  setNow(postedLate + 49 * HOUR);
  const old = await local.open(linkLate);
  if (old.status >= 500) fail(`an emailed link opened after 49 h answered ${old.status}`);
  if (local.row(late)?.status !== "pending")
    fail(
      `an emailed link opened after 49 h left the address ${local.row(late)?.status}, not pending`,
    );
  const oldForms = await forms(old.html);
  if (formTo(oldForms, "/subscription/weekly"))
    fail("an emailed link opened after 49 h shows the confirmed page");
  if (!formTo(oldForms, "/confirm/again"))
    fail('an emailed link opened after 49 h does not show the expired page (no "send again" form)');
  return (
    "The emailed confirm link confirmed the address when opened 47 h after the post, and showed the " +
    "expired page and left the address pending when opened 49 h after"
  );
});
