// Helper for 1-site-reads-no-address.mjs.
// Criterion: "The site has no code path that can read an email address."
//
// Two halves, both needed:
// 1. Real surface, local mode (local.ts): the site is wired to a store, so
//    there is something to read. A reader posts the footer's subscribe form;
//    the address lands in the private database and is confirmed. Then every
//    subscription route the site serves is called with tokens it did not
//    issue (a confirm token signed with another secret for that subscriber's
//    own id, and a made-up token): GET /confirm, /unsubscribe, /subscription;
//    POST /subscription, /subscription/weekly, /subscription/undo,
//    /confirm/again. No answer contains the address, and the stored row is
//    unchanged: without a token from the pipeline, the site gets nothing.
// 2. Code: `scripts/check-deps.ts` passes; nothing in apps/web (its source,
//    package.json and wrangler.jsonc) names `@bd/private-db`, `bd-private`
//    or the private database's file name (found in BD_DATA_DIR by its
//    `subscribers` table), so the site neither imports the schema, nor
//    binds the database on Cloudflare, nor opens the file locally.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { address, fail, isSent, makeConfirmToken, ROOT, withLocal } from "./local.ts";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "screenshots") return [];
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

await withLocal(async (local) => {
  const reader = address("private");
  const page = await local.subscribe(reader);
  if (page.status >= 400 || !isSent(page)) {
    fail(`posting the subscribe form answered ${page.status}, not the "sent" answer`);
  }
  const { secret } = await local.findSecret(reader);
  const before = local.row(reader);
  if (before === null || before.status !== "confirmed") fail("the reader could not be confirmed");

  const forged = await makeConfirmToken(`${secret}-not`, before.id, Date.now());
  const madeUp = `${before.id}.${Date.now().toString(36)}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
  const answers: [string, Awaited<ReturnType<typeof local.get>>][] = [];
  for (const token of [forged, madeUp]) {
    const t = encodeURIComponent(token);
    for (const path of [
      `/confirm?token=${t}`,
      `/unsubscribe?token=${t}`,
      `/unsubscribe/${t}`,
      `/subscription?token=${t}`,
    ]) {
      answers.push([`GET ${path.split("?")[0]}`, await local.get(path)]);
    }
    for (const path of [
      "/subscription",
      "/subscription/weekly",
      "/subscription/undo",
      "/confirm/again",
    ]) {
      answers.push([
        `POST ${path}`,
        await local.post(path, { token, edition: "weekly", language: "ja" }),
      ]);
    }
  }
  for (const [what, answer] of answers) {
    if (answer.html.includes(reader) || answer.html.includes(reader.split("@")[0] as string)) {
      fail(`${what} with a token the pipeline did not issue shows the subscriber's address`);
    }
    if (answer.status >= 500) fail(`${what} with a bad token answered ${answer.status}`);
  }
  const after = local.row(reader);
  if (JSON.stringify(after) !== JSON.stringify(before)) {
    fail(
      `requests with bad tokens changed the stored row: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
    );
  }

  const deps = spawnSync("bun", ["scripts/check-deps.ts"], { cwd: ROOT, encoding: "utf8" });
  if (deps.status !== 0)
    fail(
      `scripts/check-deps.ts fails: ${(deps.stdout + deps.stderr).trim().split("\n").slice(-3).join(" | ")}`,
    );

  const privateFile = local.privateFile();
  if (privateFile === null) fail("no private database under BD_DATA_DIR");
  const names = ["@bd/private-db", "bd-private", basename(privateFile)];
  const web = [
    ...files(join(ROOT, "apps/web/src")),
    join(ROOT, "apps/web/package.json"),
    join(ROOT, "apps/web/wrangler.jsonc"),
  ];
  for (const file of web) {
    if (!/\.(ts|tsx|mts|cts|js|mjs|json|jsonc)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    const hit = names.find((n) => text.includes(n));
    if (hit) fail(`${file.slice(ROOT.length + 1)} names ${hit}`);
  }
  return (
    `The site stores and confirms a subscriber through the pipeline, yet ${answers.length} requests to its ` +
    "subscription routes with tokens it did not issue never show the address or change the row, and apps/web " +
    `names neither @bd/private-db, bd-private nor ${basename(privateFile)}; check-deps passes`
  );
});
