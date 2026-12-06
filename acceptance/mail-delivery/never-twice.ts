// Helper for 1-never-twice.mjs.
// Criterion: "The same edition is never sent twice to the same person."
//
// Real surface (mail.ts): the local pipeline sends through SMTP to a fake
// server on 127.0.0.1. Four confirmed daily readers. On day 0 the
// connection is cut once, right after the server accepted the second
// message, so the send step meets an error halfway through (the runner
// retries a failed step; a run resumes). Then more runs the same day, a
// restart of the pipeline, and one more run. Each reader gets day 0's
// edition exactly once over all of that; day 1's edition then reaches each
// exactly once more, so day 0's was not "sent once ever" by accident.
import { address, aMonday, dayAt, fail, withPipe } from "./mail.ts";

const day = aMonday();
await withPipe(dayAt(day, 0, 7, 0), undefined, async (pipe) => {
  const readers = [address("a"), address("b"), address("c"), address("d")];
  for (const r of readers) pipe.addSubscriber(r);
  await pipe.useSmtp();
  pipe.smtp.dropAt = 2;
  for (const [hh, label] of [
    [8, "d0-0830"],
    [9, "d0-0930"],
    [10, "d0-1030"],
  ] as const)
    await pipe.tick(dayAt(day, 0, hh, 30), label);
  await pipe.close();
  await pipe.reopen();
  await pipe.tick(dayAt(day, 0, 11, 30), "d0-1130");
  for (const r of readers) {
    const n = pipe.smtp.got(r);
    if (n === 0)
      fail(
        `a confirmed daily reader got no edition on day 0 (offers seen: ${pipe.smtp.offers.length})`,
      );
    if (n > 1) fail(`a reader got day 0's edition ${n} times`);
  }
  await pipe.tick(dayAt(day, 1, 8, 30), "d1-0830");
  await pipe.tick(dayAt(day, 1, 9, 30), "d1-0930");
  for (const r of readers) {
    const n = pipe.smtp.got(r, "d1-0830") + pipe.smtp.got(r, "d1-0930");
    if (n !== 1) fail(`a reader got day 1's edition ${n} times, not once`);
  }
  return (
    "Over a send cut off halfway, later runs the same day and a restart, each of 4 readers got day 0's " +
    "edition once, and day 1's once more (fake SMTP server)"
  );
});
