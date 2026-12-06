// Helper for 4-recent-sends-results.mjs.
// Criterion: "The result of every send can be read by the Recent sends block
// in UI-53 (#156)."
//
// The block (board 49) shows per edition: when it was sent, to how many,
// delivered, failed, bounced, and its state. The desk reads it from the
// private database's `sends` and `deliveries` rows (#18), so the check reads
// them back after a real send (mail.ts): three confirmed readers, one the
// fake server accepts, one it refuses for good (550: bounced), one it
// refuses for now (451: failed, to be retried). After the run:
// - one `sends` row for the morning edition, with its edition key;
// - one `deliveries` row per reader for that send: sent (or delivered),
//   bounced, failed; the failed one with its attempts and a short error;
// - no delivery error holds an address.
import { address, aMonday, dayAt, fail, withPipe } from "./mail.ts";

const ok = address("ok");
const bounce = address("bounce");
const later = address("later");
const day = aMonday();
await withPipe(
  dayAt(day, 0, 7, 0),
  (rcpt) =>
    rcpt === bounce
      ? "550 5.1.1 No such user"
      : rcpt === later
        ? "451 4.3.0 Try again later"
        : "250 2.1.5 OK",
  async (pipe) => {
    const ids = {
      ok: pipe.addSubscriber(ok),
      bounce: pipe.addSubscriber(bounce),
      later: pipe.addSubscriber(later),
    };
    await pipe.useSmtp();
    await pipe.tick(dayAt(day, 0, 8, 30), "d0");
    if (pipe.smtp.got(ok) !== 1)
      fail(`the accepted reader got ${pipe.smtp.got(ok)} messages, not 1`);
    const sends = pipe.priv<{
      id: string;
      kind: string;
      edition_key: string | null;
      status: string;
    }>("SELECT id, kind, edition_key, status FROM sends WHERE kind = 'morning'");
    if (sends.length !== 1) fail(`${sends.length} sends rows for the morning edition, not 1`);
    const send = sends[0] as (typeof sends)[number];
    if (!send.edition_key) fail("the morning edition's sends row has no edition key");
    const rows = pipe.priv<{
      subscriber_id: string;
      status: string;
      attempts: number;
      error: string | null;
    }>("SELECT subscriber_id, status, attempts, error FROM deliveries WHERE send_id = ?", send.id);
    const of = (id: string) => rows.find((r) => r.subscriber_id === id);
    if (rows.length !== 3)
      fail(`${rows.length} deliveries rows for the send, not one per reader (3)`);
    const okRow = of(ids.ok);
    if (!okRow || !["sent", "delivered"].includes(okRow.status))
      fail(`the accepted reader's delivery is ${okRow?.status}, not sent or delivered`);
    if (of(ids.bounce)?.status !== "bounced")
      fail(`the refused (550) reader's delivery is ${of(ids.bounce)?.status}, not bounced`);
    const laterRow = of(ids.later);
    if (laterRow?.status !== "failed")
      fail(`the 451 reader's delivery is ${laterRow?.status}, not failed`);
    if (!(laterRow.attempts >= 1) || !laterRow.error)
      fail("the failed delivery records no attempt or no error");
    for (const r of rows)
      if (r.error && /@/.test(r.error)) fail("a delivery's error holds an address");
    return (
      "After a real send, the morning edition has one sends row and one deliveries row per reader: " +
      "sent, bounced (550), failed (451, with attempts and a short error, no address)"
    );
  },
);
