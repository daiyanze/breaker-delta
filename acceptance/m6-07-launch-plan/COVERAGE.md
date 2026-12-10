# Coverage: m6-07-launch-plan (#102)

Check 1 finds the plan as a Markdown file under `docs/` with "launch" in its name (`docs/launch-day.md` if there are several). It reads the desk's path, its tab ids and the English labels an editor sees ("Corrections", "Retract") from the site's code, so the withdrawal steps are checked against the real desk. It was dry-run against a sample plan, which passed, and against broken copies, which failed: an unknown tab, an unknown `bun run` script, and no owner named.

- not verified: Alert channel. (The check finds a section that names a concrete channel. Alerts (#84) are not built, so no check can see that an alert actually reaches that channel.)
- not verified: withdrawal procedure from the desk. (The check proves the steps name the real desk path, tab and action, and that each path and tab exists. It does not withdraw a summary by following the steps.)
- not verified: who answers comments and when, with the owner as the default responder. (A text check: the section names the owner, "default" and a time. Where comments are posted is outside the repository.)
- not verified: A one-page plan exists. ("One page" is estimated at 650 words or fewer and about 66 printed lines or fewer. No page is printed.)
- not covered: The owner's review of the PR settles the names and times.
