// Helper for 3-send-again-mails-new-link.mjs.
// Left open: `confirmAgain` answers "sent" but mails nothing (subscriptions.ts,
// "Here a new confirm link ... would be mailed").
//
// Real surface (harness.ts): a reader posts the form and gets the
// confirmation email, but opens its link 49 hours later: the expired page.
// They press its "send again" button (the form to /confirm/again, posted
// as the page has it). Then:
// - a second email reaches the address, with a confirm link that differs
//   from the first;
// - opening the new link at once confirms the address and shows the
//   confirmed page.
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
  const reader = address("again");
  const first = await subscribeAndMail(local, reader);
  const firstLink = local.confirmLink(first);
  setNow(now() + 49 * HOUR);
  const expired = await local.open(firstLink);
  const again = formTo(await forms(expired.html), "/confirm/again");
  if (again === undefined)
    fail('an emailed link opened after 49 h shows no "send again" form (to /confirm/again)');
  const fields: Record<string, string> = {};
  for (const i of again.inputs) if (i.type === "hidden") fields[i.name] = i.value;
  setNow(now() + 5_000);
  const sent = await local.post(again.action, fields);
  if (sent.status >= 400) fail(`pressing "send again" answered ${sent.status}`);
  const second = await local.mailTo(reader, 2);
  if (second === null) fail('pressing "send again" sent no new email to the address within 20 s');
  const secondLink = local.confirmLink(second);
  if (secondLink.pathname + secondLink.search === firstLink.pathname + firstLink.search)
    fail('the "send again" email carries the same expired link as the first');
  if (local.row(reader)?.status !== "pending")
    fail("the address was confirmed before the new link was opened");
  const page = await local.open(secondLink);
  if (page.status !== 200) fail(`the new link answered ${page.status}, not 200`);
  if (local.row(reader)?.status !== "confirmed") fail("the new link did not confirm the address");
  if (!formTo(await forms(page.html), "/subscription/weekly"))
    fail("the new link does not show the confirmed page");
  return (
    'After the emailed link expired, the expired page\'s "send again" mailed a new, different confirm ' +
    "link, and opening it confirmed the address"
  );
});
