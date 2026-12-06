// Helper for 1-nothing-on-empty-day.mjs.
// Criterion: "Nothing is sent on a day with no content." (#83; left open by
// PR #429: an empty day sends the renderer's "no waves" edition.)
//
// Real surface (mail.ts): the local pipeline sends through SMTP to a fake
// server on 127.0.0.1. One daily and one weekly reader (one in Japanese, so
// the rule is not only the English edition's). The sources return nothing
// from the start (every fetch a 404), so no wave ever forms: Sunday, and
// Monday at 08:30, 09:30 and 12:30 Tokyo are days with no content. Neither
// reader may get anything on them, not the daily edition and not Monday's
// weekly one. Then the sources come back (the recorded fixtures) and waves
// form: on Tuesday the daily reader gets one edition, and on the next
// Monday the weekly reader gets one, so the empty days were held back for
// their emptiness, not because mail was not working.
import { address, aMonday, dayAt, fail, feed, withPipe } from "./mail.ts";

const daily = address("daily");
const weekly = address("weekly");
const monday = aMonday();
feed.mode = "empty";
await withPipe(dayAt(monday, -1, 7, 0), undefined, async (pipe) => {
  pipe.addSubscriber(daily, "morning", "en");
  pipe.addSubscriber(weekly, "weekly", "ja");
  await pipe.useSmtp();

  // Days with no content.
  const empty = [
    ["sun-0830", -1, 8, 30],
    ["mon-0830", 0, 8, 30],
    ["mon-0930", 0, 9, 30],
    ["mon-1230", 0, 12, 30],
  ] as const;
  for (const [label, d, hh, mm] of empty) await pipe.tick(dayAt(monday, d, hh, mm), label);
  const waves = pipe.content<{ n: number }>("SELECT count(*) AS n FROM topics")[0]?.n;
  if (waves !== 0)
    fail(`setup: the empty days still made ${waves} topics; the sources were not empty`);
  if (pipe.smtp.messages.length > 0) {
    const subjects = pipe.smtp.messages.map(
      (m) => `${m.window}: ${m.data.split(/\r?\n/).find((l) => /^Subject:/i.test(l)) ?? "?"}`,
    );
    fail(
      `${pipe.smtp.messages.length} email(s) went out on days with no content (${subjects.join("; ")})`,
    );
  }

  // Days with content: the sources come back.
  feed.mode = "fixtures";
  await pipe.tick(dayAt(monday, 1, 6, 0), "tue-0600");
  await pipe.tick(dayAt(monday, 1, 7, 0), "tue-0700");
  await pipe.tick(dayAt(monday, 1, 8, 30), "tue-0830");
  if (pipe.smtp.got(daily, "tue-0830") !== 1)
    fail(
      `control: on Tuesday, with waves up, the daily reader got ${pipe.smtp.got(daily, "tue-0830")} editions, not 1`,
    );
  for (let d = 2; d <= 6; d++) await pipe.tick(dayAt(monday, d, 8, 30), `day${d}`);
  await pipe.tick(dayAt(monday, 7, 8, 30), "next-mon");
  if (pipe.smtp.got(weekly, "next-mon") !== 1)
    fail(
      `control: on the next Monday, after a week with waves, the weekly reader got ${pipe.smtp.got(weekly, "next-mon")} editions, not 1`,
    );
  return (
    "On days with no content (no waves) neither the daily nor the weekly reader got any email; once waves " +
    "formed the daily reader got Tuesday's edition and the weekly reader the next Monday's (fake SMTP server)"
  );
});
