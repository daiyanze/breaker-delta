// Helper for 3-double-opt-in-48h.mjs.
// Criterion: "double opt-in (the confirmation link is valid for 48 hours)".
//
// Real surface: local mode (`bun apps/local/start.ts`, see local.ts). A
// reader posts the footer's subscribe form; the address is stored in the
// private database as `pending` and the page answers `sent`. The confirm
// link (`makeConfirmToken` with local mode's secret) then decides:
// - a link made 49 hours ago: the address stays `pending`, and the page is
//   not the confirmed page (no "Switch to weekly" button);
// - a link signed with another secret: stays `pending`;
// - a link made 47 hours ago: the address becomes `confirmed`, and the page
//   is the confirmed page: it names the address and has the "Switch to
//   weekly" button (#148).
import {
  address,
  fail,
  forms,
  formTo,
  HOUR,
  isSent,
  makeConfirmToken,
  withLocal,
} from "./local.ts";

await withLocal(async (local) => {
  const probe = address("probe");
  const reader = address("optin");
  const pages = await local.subscribeAll([probe, reader]);
  for (const [i, page] of pages.entries()) {
    if (page.status >= 400 || !isSent(page)) {
      fail(
        `posting the subscribe form answered ${page.status}, not the "sent" answer (address ${i + 1})`,
      );
    }
  }
  const before = local.row(reader);
  if (before === null) fail("the subscribe form answered but stored no row in a private database");
  if (before.status !== "pending")
    fail(`a new address is stored as "${before.status}", not "pending"`);

  const { secret } = await local.findSecret(probe);
  const now = Date.now();

  const expired = await local.openConfirm(
    await makeConfirmToken(secret, before.id, now - 49 * HOUR),
  );
  if (expired.status >= 500) fail(`a 49-hour-old link answered ${expired.status}`);
  if (local.row(reader)?.status !== "pending")
    fail("a link made 49 hours ago confirmed the address");
  if (formTo(await forms(expired.html), "/subscription/weekly")) {
    fail("a link made 49 hours ago shows the confirmed page");
  }

  const forged = await local.openConfirm(await makeConfirmToken(`${secret}-not`, before.id, now));
  if (forged.status >= 500) fail(`a forged link answered ${forged.status}`);
  if (local.row(reader)?.status !== "pending")
    fail("a link signed with another secret confirmed the address");

  const good = await local.openConfirm(await makeConfirmToken(secret, before.id, now - 47 * HOUR));
  if (good.status !== 200) fail(`a 47-hour-old link answered ${good.status}, not 200`);
  if (local.row(reader)?.status !== "confirmed")
    fail("a link made 47 hours ago did not confirm the address");
  if (!good.html.includes(reader)) fail("the confirmed page does not name the address");
  if (!formTo(await forms(good.html), "/subscription/weekly")) {
    fail('the confirmed page has no "Switch to weekly" button (form to /subscription/weekly)');
  }
  return (
    "Double opt-in on local mode: the form stores the address as pending; a confirm link made 49 h ago " +
    "or signed with another secret leaves it pending, one made 47 h ago confirms it and shows the confirmed page"
  );
});
