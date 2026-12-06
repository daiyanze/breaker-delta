# [M4-11] Alerts

## Summary
No run for more than two intervals; workflow failure; verdict waiting more than three days.

## Acceptance criteria
- [ ] Each of the three conditions, produced deliberately, triggers one alert.

## Depends on
M4-09

## Left open (from PR #430, which put the alerts in the run report `/__report`): "No alert reaches anyone by itself yet. An alert is an entry in `/__report`, which the owner (or a scheduled job) has to read. Mail to the owner waits on the sender (#157 / PR #429, #82)." PR #429 (the mail sender: SMTP transport, send queue, mail step) is now merged.
