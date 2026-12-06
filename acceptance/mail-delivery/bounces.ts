// Helper for 5-three-bounces-stop.mjs.
// Criterion: "An address that bounces 3 times in a row stops receiving mail."
//
// Real surface (mail.ts), five days of morning editions. The fake server
// refuses X for good (550) every time; Y on days 0, 1 and 3 but takes it on
// days 2 and 4; Z always. X is still offered day 2's edition (two bounces
// are not enough), is stopped in the private database after its third
// (`stopped_at` set), and is not offered days 3 and 4. Y, whose bounces were
// not 3 in a row, is still offered day 4's; Z gets every edition.
import { address, aMonday, dayAt, fail, withPipe } from "./mail.ts";

const x = address("x");
const y = address("y");
const z = address("z");
const day = aMonday();
await withPipe(
  dayAt(day, 0, 7, 0),
  (rcpt, _n, window) =>
    rcpt === x || (rcpt === y && ["d0", "d1", "d3"].includes(window))
      ? "550 5.1.1 No such user"
      : "250 2.1.5 OK",
  async (pipe) => {
    const xId = pipe.addSubscriber(x);
    pipe.addSubscriber(y);
    pipe.addSubscriber(z);
    await pipe.useSmtp();
    const stopped = () =>
      pipe.priv<{ stopped_at: number | null }>(
        "SELECT stopped_at FROM subscribers WHERE id = ?",
        xId,
      )[0]?.stopped_at ?? null;
    for (let d = 0; d < 5; d++) {
      await pipe.tick(dayAt(day, d, 8, 30), `d${d}`);
      if (pipe.smtp.got(z, `d${d}`) !== 1) fail(`the working address got no edition on day ${d}`);
      if (d <= 2 && pipe.smtp.offered(x, `d${d}`) === 0)
        fail(`the bouncing address was not offered day ${d}'s edition after ${d} bounces`);
      if (d === 1 && stopped() !== null) fail("the address was stopped after 2 bounces");
      if (d === 2 && stopped() === null)
        fail("after 3 bounces in a row the address is not stopped");
      if (d >= 3 && pipe.smtp.offered(x, `d${d}`) > 0)
        fail(`the address stopped after 3 bounces was offered day ${d}'s edition`);
    }
    if (pipe.smtp.offered(y, "d4") === 0)
      fail("an address with bounces not 3 in a row (2, then a delivery, then 1) was stopped");
    return (
      "An address refused (550) 3 days in a row is stopped and offered no more editions; one with 2 bounces, " +
      "a delivery and 1 bounce still is"
    );
  },
);
