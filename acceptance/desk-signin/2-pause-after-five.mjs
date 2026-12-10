// Criterion: "After 5 failures sign-in pauses for 15 minutes and says at
// what time to try again."
//
// Real surface: `bun run local` with the password method, the sign-in page
// in a browser set to the Tokyo time zone.
// - Five wrong passwords in a row: after the fifth the page says the
//   approved "paused" sentence with a clock time 15 minutes after that try
//   (as HH:MM in UTC or in the browser's zone, a minute either way), and no
//   longer lets a password be sent (board 45: no field, the button
//   disabled).
// - Another browser, with no cookie, opening the desk during the pause sees
//   the same time and cannot send a password either: the pause is the
//   site's, not the page's.
// - The right password, sent anyway during the pause, does not open the
//   desk.

import { launch } from "./launch.mjs";
import {
  browser,
  canSubmitPassword,
  newPage,
  openFrontDoor,
  pausedPattern,
  STRINGS,
  seen,
  submitPassword,
} from "./signin.mjs";

const s = STRINGS.en;
const ZONE = "Asia/Tokyo";
const failures = [];

function clock(ms, timeZone) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms));
}

/** Every HH:MM, in UTC and in the browser's zone, between `from` and `to`. */
function times(from, to) {
  const out = new Set();
  for (let t = from; t <= to + 60000; t += 30000) {
    out.add(clock(Math.min(t, to), "UTC"));
    out.add(clock(Math.min(t, to), ZONE));
  }
  return out;
}

const site = await launch("password");
const b = await browser();
let wanted = new Set();
try {
  const { context, page } = await newPage(b, site, { lang: "en", timezoneId: ZONE });
  await openFrontDoor(page, site, "en");
  for (let attempt = 1; attempt <= 4; attempt++) await submitPassword(page, `wrong-${attempt}`);
  const before = Date.now();
  await submitPassword(page, "wrong-5");
  const after = Date.now();
  const pause = 15 * 60 * 1000;
  wanted = times(before + pause - 60000, after + pause + 60000);

  const said = (text, who) => {
    const m = pausedPattern("en", true).exec(text);
    if (m === null) {
      failures.push(`${who}: no "${s.many}" message`);
      return;
    }
    const time = `${m[1].padStart(2, "0")}:${m[2]}`;
    if (!wanted.has(time)) {
      failures.push(`${who}: it says ${time}, not 15 minutes after the fifth try`);
    }
  };
  said(await seen(page), "after the fifth wrong password");
  if (await canSubmitPassword(page, "en")) {
    failures.push("after the fifth wrong password: the page still lets a password be sent");
  }

  const other = await newPage(b, site, { lang: "en", timezoneId: ZONE });
  await openFrontDoor(other.page, site, "en");
  said(await seen(other.page), "another browser during the pause");
  if (await canSubmitPassword(other.page, "en")) {
    failures.push("another browser during the pause: the page lets a password be sent");
  }

  const res = await other.page.request.post(`${site.site}/admin/sign-in`, {
    form: { password: site.password },
    headers: { origin: site.site },
    maxRedirects: 0,
  });
  await other.page.goto(`${site.site}/admin`, { waitUntil: "networkidle" });
  if ((await other.page.getByRole("tab").count()) > 0) {
    failures.push(`the right password during the pause opened the desk (${res.status()})`);
  }
  await other.context.close();
  await context.close();
} finally {
  await b.close();
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: the pause after five wrong passwords:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: after five wrong passwords sign-in pauses: the page says to try again at the time 15 minutes on, sends no password, says the same to another browser, and the right password does not open the desk",
);
