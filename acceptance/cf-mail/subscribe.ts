// Check 4. On Cloudflare, the subscription flow runs end to end through both
// built Workers: mail on, after a cron run, bd-web's /privacy shows the
// footer's subscribe form; a browser with no script posts it with a new
// address; bd-web answers the form's "sent" state; bd-private holds the
// address `pending`; within 15 s, with no run in between, the `send_email`
// binding (a stand-in, cf.ts) receives one confirmation mail to that
// address; opening its confirm link on bd-web makes the address `confirmed`
// in bd-private. bd-web reaches the pipeline only through the service
// bindings its wrangler.jsonc names. Harness: cf.ts.
import {
  address,
  fail,
  forms,
  isConfirmLink,
  isSent,
  links,
  MAIL_ON,
  main,
  postSubscribe,
  start,
  subscribeForm,
} from "./cf.ts";

await main(async () => {
  const stack = await start({ settings: MAIL_ON });
  try {
    const { run } = await stack.cron();
    if (run?.status !== "done") fail(`the cron run did not finish: ${JSON.stringify(run)}`);
    const page = await stack.web("/privacy");
    const form = subscribeForm(await forms(page.html));
    if (page.status !== 200 || !form)
      fail(`with mail on, bd-web's /privacy (${page.status}) shows no form posting to /subscribe`);
    const reader = address("subscribe");
    const answer = await postSubscribe(stack, form, reader);
    const row = () =>
      stack.private
        ?.prepare("SELECT status FROM subscribers WHERE email = ?")
        .bind(reader)
        .first<{ status: string }>();
    if (!isSent(answer.html))
      fail(
        `bd-web answered the subscribe post ${answer.status} without the form's "sent" state; bd-private row: ${JSON.stringify(await row())}`,
      );
    const pending = await row();
    if (pending?.status !== "pending")
      fail(
        `after the form's "sent" answer bd-private holds ${JSON.stringify(pending)} for the address, not pending`,
      );
    const got = await stack.waitFor(reader, 1, 15_000);
    if (got.length !== 1)
      fail(
        `within 15 s of the form's answer the send_email binding received ${got.length} messages for the address (want 1)`,
      );
    const all = links(got[0] as (typeof got)[number]);
    const confirm = all.find(isConfirmLink);
    if (!confirm)
      fail(
        `the confirmation mail has no confirm link; links: ${all.map((u) => u.pathname).join(", ") || "none"}`,
      );
    const opened = await stack.web(`${confirm.pathname}${confirm.search}`);
    const after = await row();
    if (opened.status >= 400 || after?.status !== "confirmed")
      fail(
        `opening the confirm link on bd-web answered ${opened.status}; bd-private holds ${JSON.stringify(after)}, not confirmed`,
      );
    return `through the built bd-web and bd-pipeline: the /privacy form's post answered "sent", bd-private stored the address pending, the send_email binding received one confirmation mail to it with no run in between, and its confirm link opened on bd-web (${opened.status}) made the address confirmed`;
  } finally {
    await stack.stop();
  }
});
