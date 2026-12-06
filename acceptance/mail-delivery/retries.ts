// Helper for 8-retries-failures.mjs.
// Request: "a send queue that sends in batches and retries failures".
//
// Real surface (mail.ts): the fake server refuses R for now (451) during the
// whole 08:30 run, and takes it afterwards; A is always taken. After the
// 08:30 run R has nothing and its delivery is failed; within the next three
// hourly runs R gets day 0's edition, once, and its delivery is then sent
// (or delivered) after more than one attempt. A gets it once.
import { address, aMonday, dayAt, fail, withPipe } from "./mail.ts";

const r = address("retry");
const a = address("ok");
const day = aMonday();
await withPipe(
  dayAt(day, 0, 7, 0),
  (rcpt, _n, window) =>
    rcpt === r && window === "d0-0830" ? "451 4.3.0 Try again later" : "250 2.1.5 OK",
  async (pipe) => {
    const rId = pipe.addSubscriber(r);
    pipe.addSubscriber(a);
    await pipe.useSmtp();
    await pipe.tick(dayAt(day, 0, 8, 30), "d0-0830");
    if (pipe.smtp.got(a) !== 1) fail(`the accepted reader got ${pipe.smtp.got(a)} editions, not 1`);
    if (pipe.smtp.offered(r) === 0) fail("the reader was never offered the edition");
    const row = () =>
      pipe.priv<{ status: string; attempts: number }>(
        "SELECT d.status, d.attempts FROM deliveries d JOIN sends s ON s.id = d.send_id WHERE s.kind = 'morning' AND d.subscriber_id = ?",
        rId,
      )[0];
    if (row()?.status !== "failed")
      fail(`after a 451 the delivery is ${row()?.status}, not failed`);
    for (const hh of [9, 10, 11]) {
      if (pipe.smtp.got(r) > 0) break;
      await pipe.tick(dayAt(day, 0, hh, 30), `d0-${hh}30`);
    }
    if (pipe.smtp.got(r) !== 1)
      fail(`within three hourly runs the refused reader got ${pipe.smtp.got(r)} editions, not 1`);
    const after = row();
    if (!after || !["sent", "delivered"].includes(after.status) || after.attempts < 2)
      fail(`after the retry the delivery is ${after?.status} after ${after?.attempts} attempts`);
    if (pipe.smtp.got(a) !== 1) fail("the retry sent the accepted reader the edition again");
    return "A delivery refused for now (451) is failed, retried by a later run and then sent once (attempts >= 2)";
  },
);
