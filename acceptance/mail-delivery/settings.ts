// Helper for 6-settings-and-secrets.mjs.
// Criterion: "Send time, time zone and delivery method are settings
// (defaults: 08:00, Asia/Tokyo); credentials are secrets and stay out of the
// settings table."
//
// - The settings schema's defaults: a delivery method "off" (that takes
//   "smtp"), `mailSendTime` "08:00", `timeZone` "Asia/Tokyo".
// - Real surface (mail.ts): with the defaults, a reader gets nothing from a
//   run at 07:30 Tokyo and the edition from the run at 08:30. The desk then
//   sets `mailSendTime` 10:00 and `timeZone` UTC: the next day, a run at
//   09:30 UTC (18:30 Tokyo) sends nothing and one at 10:30 UTC sends it.
// - The SMTP password, given only in the environment (the secret reader),
//   reached the SMTP server in AUTH, and is in no file of the data folder
//   (the content database with its settings table, the private database,
//   their journals) and not in the desk's settings view.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  address,
  aMonday,
  DAY,
  dayAt,
  defaults,
  fail,
  methodKey,
  SMTP_USER,
  withPipe,
} from "./mail.ts";

const key = methodKey();
const wrong =
  key === null
    ? 'no delivery-method setting: none whose default is "off" and which takes "smtp"'
    : defaults.mailSendTime !== "08:00"
      ? `the send time defaults to ${defaults.mailSendTime}`
      : defaults.timeZone !== "Asia/Tokyo"
        ? `the time zone defaults to ${defaults.timeZone}`
        : null;
if (wrong !== null) {
  console.error(`FAIL: ${wrong}`);
  process.exit(1);
}

const day = aMonday();
const utc = (days: number, hh: number, mm: number) =>
  Date.UTC(day[0], day[1] - 1, day[2], hh, mm) + days * DAY;
await withPipe(dayAt(day, 0, 7, 0), undefined, async (pipe) => {
  const reader = address("reader");
  pipe.addSubscriber(reader);
  await pipe.useSmtp();
  await pipe.tick(dayAt(day, 0, 7, 30), "tokyo-0730");
  if (pipe.smtp.got(reader) > 0)
    fail("the edition went out at 07:30 Tokyo, before the 08:00 default");
  await pipe.tick(dayAt(day, 0, 8, 30), "tokyo-0830");
  if (pipe.smtp.got(reader, "tokyo-0830") !== 1)
    fail(`the run at 08:30 Tokyo sent ${pipe.smtp.got(reader, "tokyo-0830")} editions, not 1`);

  await pipe.change({ mailSendTime: "10:00", timeZone: "UTC" });
  await pipe.tick(utc(1, 9, 30), "utc-0930");
  if (pipe.smtp.got(reader, "utc-0930") > 0)
    fail("with send time 10:00 UTC, the edition went out at 09:30 UTC");
  await pipe.tick(utc(1, 10, 30), "utc-1030");
  if (pipe.smtp.got(reader, "utc-1030") !== 1)
    fail("with send time 10:00 UTC, the run at 10:30 UTC sent no edition");

  if (!pipe.smtp.auth.some((a) => a.user === SMTP_USER && a.password === pipe.password))
    fail("the SMTP password from the secrets never reached the server in AUTH");
  const view = JSON.stringify(await pipe.lp.desk.settings());
  if (view.includes(pipe.password)) fail("the SMTP password is in the desk's settings view");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  for (const file of walk(pipe.dataDir)) {
    if (file.endsWith("keys.env")) continue;
    if (readFileSync(file).includes(pipe.password))
      fail(`the SMTP password is stored in ${file.slice(pipe.dataDir.length + 1)}`);
  }
  return (
    `Delivery method (${key}, default off), send time 08:00 and Asia/Tokyo are settings that decide when mail ` +
    "goes out (moved to 10:00 UTC by the desk); the SMTP password came from the secrets and is in no stored file"
  );
});
