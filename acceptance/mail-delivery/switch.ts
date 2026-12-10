// Helper for 2-switch-no-migration.mjs.
// Criterion: "Changing the delivery method needs no migration of the list."
//
// Real surface (mail.ts). Three confirmed readers are put on the list while
// the delivery method is Off (the default); a run then sends nothing. The
// method is changed to SMTP (server 1): the next edition reaches all three.
// It is changed to Off, then to SMTP on another server (server 2): the next
// edition reaches all three there. Between the first look and the last, the
// private database applied no migration, its tables are the same, and the
// readers' rows (address, language, edition, status, confirmation, token
// key) are untouched: nothing was done to the list.
import { address, aMonday, dayAt, fail, fakeSmtp, methodKey, withPipe } from "./mail.ts";

const day = aMonday();
await withPipe(dayAt(day, 0, 7, 0), undefined, async (pipe) => {
  const readers = [address("a"), address("b"), address("c")];
  for (const r of readers) pipe.addSubscriber(r);
  const snapshot = () =>
    JSON.stringify({
      migrations: pipe.priv("SELECT name FROM _migrations ORDER BY name"),
      tables: pipe.priv("SELECT type, name, sql FROM sqlite_master ORDER BY name"),
      list: pipe.priv(
        "SELECT id, email, lang, edition, status, confirmed_at, token_key FROM subscribers ORDER BY id",
      ),
    });
  const before = snapshot();
  await pipe.tick(dayAt(day, 0, 8, 30), "off");
  if (pipe.smtp.offers.length > 0) fail("mail went out while the delivery method was Off");

  await pipe.useSmtp();
  await pipe.tick(dayAt(day, 1, 8, 30), "smtp-1");
  for (const r of readers)
    if (pipe.smtp.got(r, "smtp-1") !== 1)
      fail(`after switching to SMTP, a reader got ${pipe.smtp.got(r, "smtp-1")} editions, not 1`);

  const key = methodKey() as string;
  await pipe.change({ [key]: "off" });
  await pipe.tick(dayAt(day, 2, 8, 30), "off-again");
  if (pipe.smtp.offered(readers[0] as string, "off-again") > 0)
    fail("mail went out after the delivery method was set back to Off");

  const second = await fakeSmtp();
  try {
    second.window = "smtp-2";
    await pipe.useSmtp(second);
    await pipe.tick(dayAt(day, 3, 8, 30), "smtp-2");
    for (const r of readers)
      if (second.got(r) !== 1)
        fail(
          `after switching to another SMTP server, a reader got ${second.got(r)} editions there, not 1`,
        );
  } finally {
    await second.stop();
  }
  if (snapshot() !== before)
    fail(
      "the private database's migrations, tables or list rows changed while the method was changed",
    );
  return (
    "Off -> SMTP -> Off -> another SMTP server: each switch reached all 3 readers with no migration " +
    "and no change to the list's rows or tables"
  );
});
