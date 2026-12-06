# Coverage: mail-delivery (#157)

Checks 1, 2 and 4 to 9 run the pipeline's local adapter in process
(`startPipeline`, fixture sources, fake model) with a clock the check moves,
and a fake SMTP server on 127.0.0.1 (`smtp.ts`). Check 3 runs local mode
(`bun apps/local/start.ts`) as a user does. What the checks rely on, beyond
the code as it is, is written at the top of `mail.ts`: a delivery-method
setting whose default is "off" and which takes "smtp"; SMTP's host, port,
user and password read through the secret reader as `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` (or `SMTP_URL`); a 550 refusal is
a bounce, a 451 a failure to retry.

- not verified: a generic SMTP implementation of the sender interface next to Cloudflare Email Sending. (The SMTP side is run against a fake server in every check; "next to Cloudflare Email Sending" and the sender interface's shape are not checked, and no Cloudflare transport is run.)
- not verified: a send queue that sends in batches and retries failures. (Check 8 proves retries of a 451 by later runs; batching, its size and pacing are not checked.)
- not verified: storing preferences (daily, weekly, language) and bounce records in the private database (#18). (Daily and weekly are used by check 9 and bounces read back by checks 4 and 5; that each message is written in the reader's language is not checked.)
- not verified: Changing the delivery method needs no migration of the list. (Check 2 switches Off, SMTP, Off and a second SMTP server; a switch to Cloudflare Email Sending cannot run locally.)
- not verified: With no delivery method configured the whole mail feature is off. (Check 3 sees the form and the subscribe post, check 7 the sending; the desk's Mail tab (#156) does not exist yet and is not checked.)
- not verified: The result of every send can be read by the Recent sends block in UI-53 (#156). (Check 4 reads the `sends` and `deliveries` rows the block is to read, for an edition; the block itself and hand-written emails (#156) do not exist yet.)
- not verified: An address that bounces 3 times in a row stops receiving mail. (Check 5 uses synchronous SMTP refusals; bounces reported later, by a bounce email or by Cloudflare's reporting, are not run.)
- not covered: Cloudflare Email Sending is in beta: check its documentation for how bounces are reported before building on it. (A step of the writer's work, read in the PR; no check can see it.)
- not verified: Send time, time zone and delivery method are settings (defaults: 08:00, Asia/Tokyo); credentials are secrets and stay out of the settings table. (Check 6 runs locally with the secrets in the environment; the Worker's secrets on Cloudflare are not run.)
- not verified: Sending runs in `apps/pipeline` as a step of the step runner (#83; no Cloudflare Workflows, ADR 0018); a local install can send mail only when the user configures SMTP, and is Off by default. (Check 7 runs the local adapter; the Cloudflare adapter's cron is not run, and "no Cloudflare Workflows" is a text search.)
- not covered: Design: board 49, `DeskMail2.dc.html`; live copies. (The Mail tab's look is #156's.)
- not covered: Depends on, Related, and the 2026-11-23 update. (History, not behaviour.)
- not covered: Definition of done: `bun run check` passes; rule changes are tested; no invariant in `CLAUDE.md` is broken. (Process, run by the writer and review.)
