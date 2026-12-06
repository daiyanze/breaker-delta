# Coverage: alert-mail (#84, the part PR #430 left open)

Checks 1 to 3 run the pipeline's local adapter in process (`startPipeline`,
fixture sources, fake model) with a clock the check moves, mail on over SMTP
to a fake server on 127.0.0.1, and count the messages that server accepts
for the owner's address. What they rely on is written at the top of
`pipe.ts`: mail turned on as the mail sender's checks do, and the owner's
address given as the sender address, as any settings key about the owner,
alerts, an admin or notifications, and as the environment variables listed
there.

- not verified: No run for more than two intervals; workflow failure; verdict waiting more than three days. (Each condition is produced in process on local mode with SMTP; the Cloudflare adapter, its cron and Cloudflare Email Sending are not run. For "no run", the pipeline is stopped through the gap and the alert is looked for once it runs again; an alert sent while nothing of the pipeline runs at all, by an outside watchdog, cannot be seen.)
- not verified: Each of the three conditions, produced deliberately, triggers one alert. ("One alert" is one message to the owner's address over SMTP, counted over the runs that follow while the condition holds or just after; an alert by another channel (an issue, a desk notice) or to an owner's address read from a place `pipe.ts` does not fill is not seen. Only check 2 looks at what the mail says: that it names the failed step.)
- not covered: Depends on M4-09 (history; the sender of PR #429 is used by every check, not checked on its own)
- not covered: Left open (from PR #430 ...) ... PR #429 is now merged. (context; checks 1 to 3 are its proof)
