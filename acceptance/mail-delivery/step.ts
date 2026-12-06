// Helper for 7-send-step-off-by-default.mjs.
// Criterion: "Sending runs in `apps/pipeline` as a step of the step runner
// (#83; no Cloudflare Workflows, ADR 0018); a local install can send mail
// only when the user configures SMTP, and is Off by default."
//
// Real surface (mail.ts): a fresh local install with a confirmed reader and
// SMTP's secrets present, but the delivery method left at its default. A run
// after the send time makes no SMTP connection that offers anyone mail. Then
// the method is set to SMTP: the next run sends the edition, and the step
// runner's `run_steps` for that run's slot hold a finished step for mail
// (its name says mail, send, digest or edition), which is also in the run's
// step list (`STEP_NAMES`). No Cloudflare Workflow in apps/pipeline.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { address, aMonday, dayAt, fail, ROOT, withPipe } from "./mail.ts";

const MAIL_STEP = /mail|send|digest|edition/i;
const day = aMonday();
await withPipe(dayAt(day, 0, 7, 0), undefined, async (pipe) => {
  const reader = address("reader");
  pipe.addSubscriber(reader);
  await pipe.tick(dayAt(day, 0, 8, 30), "default");
  if (pipe.smtp.offers.length > 0 || pipe.smtp.messages.length > 0)
    fail("a fresh install offered mail through SMTP before the delivery method was set");

  await pipe.useSmtp();
  const run = await pipe.tick(dayAt(day, 1, 8, 30), "smtp");
  if (pipe.smtp.got(reader, "smtp") !== 1)
    fail(`with SMTP configured the reader got ${pipe.smtp.got(reader, "smtp")} editions, not 1`);
  const steps = pipe.content<{ step: string; status: string }>(
    "SELECT step, status FROM run_steps WHERE slot = ?",
    run.slot,
  );
  const mail = steps.filter((s) => MAIL_STEP.test(s.step));
  if (mail.length === 0)
    fail(
      `the run that sent the edition has no mail step in run_steps (${steps.map((s) => s.step).join(", ")})`,
    );
  if (!mail.some((s) => s.status === "done")) fail("the run's mail step did not finish");
  const { STEP_NAMES } = await import(`${ROOT}/apps/pipeline/src/core/steps.ts`);
  if (!mail.some((s) => (STEP_NAMES as readonly string[]).includes(s.step)))
    fail("the mail step is not in the run's step list (STEP_NAMES)");

  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });
  const pipelineDir = join(ROOT, "apps/pipeline");
  for (const file of [...walk(join(pipelineDir, "src")), join(pipelineDir, "wrangler.jsonc")]) {
    const text = readFileSync(file, "utf8");
    if (/WorkflowEntrypoint|cloudflare:workflows|"workflows"\s*:/.test(text))
      fail(`a Cloudflare Workflow in ${file.slice(ROOT.length + 1)}`);
  }
  return (
    `Off by default: no SMTP offer from a fresh install; with SMTP set, the run's step "${mail[0]?.step}" ` +
    "in run_steps sent the edition; no Cloudflare Workflow"
  );
});
