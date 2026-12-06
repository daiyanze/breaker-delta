// Helper for 1-form-sends-confirm-email.mjs.
// Left open by PR #425 and the review of #429: the form answers "check your
// email", but nothing sends the confirmation email.
//
// Real surface (harness.ts): local mode with mail on (SMTP to a fake server
// on 127.0.0.1). A reader posts the footer's subscribe form on /privacy and
// sees the "sent" answer. Then, with no run of the pipeline in between:
// - exactly one email reaches the fake server, addressed to that address
//   alone, from the configured sender (desk@example.org);
// - it carries the site's confirm link;
// - opening that link on the site answers 200 with the confirmed page (it
//   names the address and has the "Switch to weekly" button, a form to
//   /subscription/weekly), and the private database now holds the address
//   as confirmed.
import { aTuesday, dayAt, fail, forms, formTo, subscribeAndMail, withLocal } from "./harness.ts";
import { address } from "./smtp.ts";

await withLocal(dayAt(aTuesday(), 0, 7, 0), async (local) => {
  const reader = address("form");
  const mail = await subscribeAndMail(local, reader);
  if (mail.to.length !== 1)
    fail(`the confirmation email went to ${mail.to.length} recipients, not 1`);
  if (!/desk@example\.org/i.test(mail.data) && mail.from !== "desk@example.org")
    fail("the confirmation email is not from the configured sender (desk@example.org)");
  const link = local.confirmLink(mail);
  await new Promise((r) => setTimeout(r, 2000));
  const all = local.messagesTo(reader).length;
  if (all !== 1) fail(`one subscribe post sent ${all} emails to the address, not 1`);
  const page = await local.open(link);
  if (page.status !== 200) fail(`the emailed confirm link answered ${page.status}, not 200`);
  if (local.row(reader)?.status !== "confirmed")
    fail(
      `after the emailed link was opened the address is ${local.row(reader)?.status}, not confirmed`,
    );
  if (!page.html.includes(reader))
    fail("the page the emailed link opens does not name the address");
  if (!formTo(await forms(page.html), "/subscription/weekly"))
    fail('the page the emailed link opens is not the confirmed page (no "Switch to weekly" form)');
  return (
    "Posting the subscribe form with mail on sent one confirmation email to that address alone; " +
    "its link opened the confirmed page on the site and stored the address as confirmed"
  );
});
