// Check 6. The owner's steps are written down, and what they say works. A
// Markdown file under docs/ (ADRs aside) gives a `send_email` binding in a
// wrangler snippet (`"send_email": [{ "name": … }]`); the same file gives
// the command that applies bd-private's migrations
// (`wrangler d1 migrations apply bd-private` or the binding's name) and
// names the two secrets the Worker reads, `ALERT_EMAIL` and
// `SUBSCRIBE_SECRET`. Then the built Worker, with the stand-in binding
// bound under the documented name(s) only (cf.ts), mails a due alert to
// the owner: the documented name is the one the Worker reads.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  documentedEmailNames,
  fail,
  MAIL_ON,
  main,
  OWNER,
  privateEntry,
  ROOT,
  readConfig,
  seedOldRun,
  start,
  toOf,
} from "./cf.ts";

await main(async () => {
  const entry = privateEntry(readConfig("pipeline"));
  const docs = documentedEmailNames().filter((d) => d.file.startsWith("docs/"));
  if (docs.length === 0)
    fail('no Markdown file under docs/ gives a `"send_email": [{ "name": … }]` binding snippet');
  const apply = new RegExp(`migrations\\s+apply\\s+(?:${PRIVATE_RE(entry.binding)})\\b`);
  const doc = docs.find((d) => {
    const text = readFileSync(join(ROOT, d.file), "utf8");
    return apply.test(text) && text.includes("ALERT_EMAIL") && text.includes("SUBSCRIBE_SECRET");
  });
  if (!doc)
    fail(
      `${docs.map((d) => d.file).join(", ")} give a send_email binding, but none also gives \`wrangler d1 migrations apply ${entry.database_name}\` and names ALERT_EMAIL and SUBSCRIBE_SECRET`,
    );
  const stack = await start({ email: "documented", settings: MAIL_ON });
  try {
    await seedOldRun(stack);
    const { run } = await stack.cron();
    if (run?.status !== "done") fail(`the cron run did not finish: ${JSON.stringify(run)}`);
    const got = (await stack.sent()).filter((m) => toOf(m).includes(OWNER));
    if (got.length !== 1)
      fail(
        `with the binding named only as documented (${stack.emailNames.join(", ")}), the owner got ${got.length} alert mails (want 1)`,
      );
    return `${doc.file} gives the send_email binding (${doc.names.join(", ")}), the bd-private migrations command and the secrets ALERT_EMAIL and SUBSCRIBE_SECRET; bound under that name only, the built Worker mailed the due alert to the owner`;
  } finally {
    await stack.stop();
  }
});

function PRIVATE_RE(binding: string): string {
  return ["bd-private", binding].map((s) => s.replace(/[-\\^$*+?.()|[\]{}]/g, "\\$&")).join("|");
}
