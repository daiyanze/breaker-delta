// Criterion: "Provider keys and other secrets are shown as references only;
// they are never stored in the settings table or written to logs (#42)."
//
// Real surface: `bun run local` with the desk behind a password, a summary
// provider in the settings whose key is the reference DESK_TABS_PROVIDER_KEY,
// and that variable set to a key made here. In a browser, signed in with the
// password, as an editor:
// - every one of the five tabs is opened; the Settings tab shows the
//   provider with its key's reference (DESK_TABS_PROVIDER_KEY);
// - a setting is changed and saved from the Settings tab ("Scan every").
// Then: no page of the desk holds the key or the password; the settings
// table and its history (and every other file in the data folder) hold
// neither, and still name the key by its reference; the launcher's output
// (the logs of the site and the pipeline) holds neither.
import {
  browser,
  contentProblems,
  launch,
  openDesk,
  openTab,
  PROVIDER_REF,
  picture,
  S,
  seed,
  sql,
  submitThrough,
  textOf,
} from "./desk.mjs";

const failures = [];
let shot = null;
const local = await launch("password");
const b = await browser();
try {
  const seeded = await seed(local);
  const secrets = { "the provider key": local.secret, "the desk password": local.password };
  const { context, page } = await openDesk(b, local);
  const pages = [];
  for (let i = 0; i < 5; i++) {
    await openTab(page, i);
    pages.push(await page.content());
  }
  const p = await openTab(page, 0);
  shot = await picture(page, "settings-provider");
  const missing = await contentProblems(page, 0, local, seeded);
  if (missing.length > 0) failures.push(...missing);
  else if (!(await textOf(p)).includes(PROVIDER_REF)) {
    failures.push(
      `the Settings tab does not show the provider's key by its reference ${PROVIDER_REF}`,
    );
  }

  if (missing.length === 0) {
    const interval = p.getByLabel(S.ivL).first();
    const old = seeded.settings.runIntervalMinutes;
    if ((await interval.evaluate((e) => e.tagName)) === "SELECT") {
      const values = await interval.evaluate((e) => [...e.options].map((o) => o.value));
      const other = values.find(
        (v) => v !== "" && v !== String(old) && v !== (old / 60).toString(),
      );
      await interval.selectOption(other ?? values.at(-1));
    } else {
      await interval.fill(String(old === 30 ? 120 : 30));
    }
    const form = p.locator("form").filter({ has: interval });
    const save = form
      .locator("button:not([type=button]):not([type=reset]), input[type=submit]")
      .filter({ hasText: S.save });
    if ((await save.count()) === 0) {
      failures.push(`no "${S.save}" button for "${S.ivL}" on the Settings tab`);
    } else {
      const changed = async () =>
        JSON.parse((await sql(local, "SELECT json FROM settings LIMIT 1"))[0].json)
          .runIntervalMinutes !== old;
      if ((await submitThrough(page, save.first(), changed)) === null) {
        failures.push(`saving "${S.ivL}" from the Settings tab changed nothing`);
      }
      pages.push(await page.content());
    }
  }
  await context.close();

  const stored = await sql(
    local,
    "SELECT json FROM settings UNION ALL SELECT json FROM settings_history",
  );
  const now = JSON.parse((await sql(local, "SELECT json FROM settings LIMIT 1"))[0].json);
  if (!(now.summarizeProviders ?? []).some((pr) => pr.apiKeyRef === PROVIDER_REF)) {
    failures.push("the settings no longer name the provider's key by its reference");
  }
  for (const [what, value] of Object.entries(secrets)) {
    if (pages.some((h) => h.includes(value))) failures.push(`a desk page shows ${what}`);
    if (stored.some((r) => r.json.includes(value)))
      failures.push(`the settings table holds ${what}`);
    else if (local.files().includes(value))
      failures.push(`a file in the data folder holds ${what}`);
    if (local.output().includes(value)) failures.push(`the logs hold ${what}`);
  }
} finally {
  await b.close();
  await local.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: secrets on the desk:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  `PASS: the Settings tab shows the provider key only as ${PROVIDER_REF}; after opening all five tabs and saving a setting, neither the key nor the desk password is in any desk page, the settings table, the data folder or the logs${shot ? `; picture: ${shot}` : ""}`,
);
