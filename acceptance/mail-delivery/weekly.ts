// Helper for 9-weekly-on-monday.mjs.
// Request: "the weekly edition's schedule" (board 49: weekly edition on
// Monday, at the send time).
//
// Real surface (mail.ts): one daily and one weekly reader; runs at 08:30
// Tokyo on a Sunday, the Monday after and the Tuesday. The daily reader gets
// one edition each day; the weekly reader one, on Monday only.
import { address, aMonday, dayAt, fail, withPipe } from "./mail.ts";

const daily = address("daily");
const weekly = address("weekly");
const monday = aMonday();
await withPipe(dayAt(monday, -1, 7, 0), undefined, async (pipe) => {
  pipe.addSubscriber(daily, "morning");
  pipe.addSubscriber(weekly, "weekly");
  await pipe.useSmtp();
  const days = [
    ["sunday", -1, 0],
    ["monday", 0, 1],
    ["tuesday", 1, 0],
  ] as const;
  for (const [name, offset, expected] of days) {
    await pipe.tick(dayAt(monday, offset, 8, 30), name);
    if (pipe.smtp.got(daily, name) !== 1)
      fail(`the daily reader got ${pipe.smtp.got(daily, name)} editions on ${name}, not 1`);
    if (pipe.smtp.got(weekly, name) !== expected)
      fail(
        `the weekly reader got ${pipe.smtp.got(weekly, name)} editions on ${name}, not ${expected}`,
      );
  }
  return "The weekly reader got one edition, on Monday at 08:30 Tokyo; the daily reader one each day";
});
