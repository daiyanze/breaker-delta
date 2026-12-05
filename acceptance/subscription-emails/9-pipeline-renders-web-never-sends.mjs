// Criterion 9: "Emails are rendered and sent by `apps/pipeline`; `apps/web` never sends mail."
// - Rendered by apps/pipeline: the pipeline's mail.ts renders all three
//   emails (confirm, morning, weekly) to non-empty HTML and text, and each of
//   the three is a function of the pipeline's MailEntrypoint in
//   apps/pipeline/src/cloudflare/worker.ts (the named entrypoint the
//   subscribe flow and the digest call), found by the same names.
// - apps/web never sends mail: in apps/web (source, scripts, tests, package.json,
//   wrangler config) there is no `send_email` binding, no `cloudflare:email`
//   import, no mail library (nodemailer, worker-mailer, mimetext, resend,
//   @sendgrid, postmark, mailgun, smtp), no import of @bd/mail, no SMTP
//   address or port, and no call to a send method on an email binding; and
//   scripts/check-deps.ts (which keeps apps/web from importing @bd/mail)
//   still has its @bd/mail rule and passes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fail, filesUnder, ROOT, renderEmails } from "./helpers.mjs";

const problems = [];

const { emails } = renderEmails();
for (const kind of ["confirm", "morning", "weekly"]) {
  const mine = emails.filter((e) => e.kind === kind);
  if (mine.length !== 3 || mine.some((e) => !e.html.trim() || !e.text.trim())) {
    problems.push(`apps/pipeline does not render the ${kind} email in en, zh and ja`);
  }
}

const worker = readFileSync(join(ROOT, "apps/pipeline/src/cloudflare/worker.ts"), "utf8");
const entry = worker.match(/class\s+MailEntrypoint\b[\s\S]*?\n}\n/)?.[0];
if (!entry) problems.push("apps/pipeline/src/cloudflare/worker.ts has no MailEntrypoint class");
else {
  const methods = [...entry.matchAll(/^\s+(?:async\s+)?([A-Za-z_]\w*)\s*\(/gm)].map((m) => m[1]);
  for (const [kind, re] of Object.entries({
    confirm: /confirm/i,
    morning: /morning|daily/i,
    weekly: /weekly/i,
  })) {
    if (!methods.some((m) => re.test(m)))
      problems.push(`MailEntrypoint has no ${kind} method (has: ${methods.join(", ")})`);
  }
}

const WEB_RULES = [
  [/send_email/, "a send_email binding"],
  [/cloudflare:email/, "a cloudflare:email import"],
  [
    /["'](nodemailer|worker-mailer|mimetext|resend|postmark|mailgun[\w.-]*|@sendgrid\/[\w-]+|[\w@/-]*smtp[\w-]*)["']/i,
    "a mail library",
  ],
  [/["']@bd\/mail["']/, "an import of @bd/mail"],
  [/\bsmtps?:\/\/|\bport\s*[:=]\s*(25|465|587|2525)\b/i, "an SMTP address or port"],
  [/\b(env|this\.env)\.[A-Z_]*(EMAIL|MAIL)[A-Z_]*\.send\s*\(/, "a send call on an email binding"],
  [/new\s+EmailMessage\b/, "an EmailMessage"],
];
const webFiles = filesUnder("apps/web").filter((f) =>
  /\.(ts|tsx|mts|js|mjs|json|jsonc|toml)$/.test(f),
);
for (const f of webFiles) {
  const text = readFileSync(join(ROOT, f), "utf8");
  for (const [re, what] of WEB_RULES)
    if (re.test(text)) problems.push(`apps/web sends mail? ${f} has ${what}`);
}

// check-deps keeps its @bd/mail rule and passes.
const r = (await import("node:child_process")).spawnSync("bun", ["scripts/check-deps.ts"], {
  cwd: ROOT,
  encoding: "utf8",
});
if (r.status !== 0)
  problems.push(`check-deps fails on the tree as it is:\n${(r.stdout + r.stderr).slice(-800)}`);
const deps = readFileSync(join(ROOT, "scripts/check-deps.ts"), "utf8");
if (!/@bd\/mail/.test(deps)) problems.push("scripts/check-deps.ts names no rule for @bd/mail");

if (problems.length) fail(problems.join("\n"));
console.log(
  `PASS: apps/pipeline renders confirm, morning and weekly and its MailEntrypoint serves each; nothing in apps/web (${webFiles.length} files) can send mail`,
);
