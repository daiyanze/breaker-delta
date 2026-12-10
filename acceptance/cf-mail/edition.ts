// Check 2. On Cloudflare, an edition reaches a subscriber through the
// `send_email` binding: a confirmed morning reader in bd-private with an
// edition queued for them and not sent yet; one cron run of the built
// Worker, mail on; the binding (a stand-in, cf.ts) receives exactly one
// message to that reader, from the sender address the settings give, with a
// subject, an HTML and a text part, and a List-Unsubscribe header; bd-private
// records the delivery `sent`. Harness: cf.ts.
import { address, FROM, fail, MAIL_ON, main, seedQueued, start, toOf } from "./cf.ts";

await main(async () => {
  const stack = await start({ settings: MAIL_ON });
  try {
    const reader = address("edition");
    const { sendId, subscriberId } = await seedQueued(stack, reader);
    const { outcome, run } = await stack.cron();
    if (outcome !== "ok" || run?.status !== "done")
      fail(`the cron run did not finish: outcome ${outcome}, run ${JSON.stringify(run)}`);
    const got = (await stack.sent()).filter((m) => toOf(m).includes(reader));
    const delivery = await stack.private
      ?.prepare(
        "SELECT status, attempts, error FROM deliveries WHERE send_id = ? AND subscriber_id = ?",
      )
      .bind(sendId, subscriberId)
      .first<{ status: string; attempts: number; error: string | null }>();
    if (got.length !== 1)
      fail(
        `the send_email binding received ${got.length} messages for the queued reader (want 1); delivery ${JSON.stringify(delivery)}`,
      );
    const m = got[0] as (typeof got)[number];
    const from = typeof m.from === "string" ? m.from : m.from?.email;
    if (from !== FROM) fail(`the edition is from ${JSON.stringify(m.from)}, not ${FROM}`);
    if (!m.subject || !m.html || !m.text)
      fail("the edition lacks a subject, an HTML or a text part");
    const unsub = Object.entries(m.headers ?? {}).find(
      ([k]) => k.toLowerCase() === "list-unsubscribe",
    );
    if (!unsub || !/unsubscribe/.test(unsub[1]))
      fail(`the edition has no List-Unsubscribe header: ${JSON.stringify(m.headers)}`);
    if (delivery?.status !== "sent")
      fail(`bd-private records the delivery as ${JSON.stringify(delivery)}, not sent`);
    return `one cron run of the built bd-pipeline sent the queued edition through the send_email binding: one message to the reader, from ${FROM}, subject "${m.subject}", HTML, text and List-Unsubscribe; bd-private records the delivery sent`;
  } finally {
    await stack.stop();
  }
});
