# Evidence: export-workflow

**pass** · 3 of 3 checks pass · head c8b8bd5f · plan 6e7852d · lock 501b9d32a438
2026-12-06T13:44:07.781Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not covered: 432 合并了 (a statement that PR #432 is merged; nothing to build or check)
- not verified: 接着做 85 — a scheduled export run on Cloudflare's data that pushes to the repository the owner names. (Checks 1 and 3 run the scheduled workflow's own steps on this machine with a simulator, sim.ts: its cron never fires, `uses:` steps other than cloudflare/wrangler-action are skipped, wrangler is a fake that answers `d1 export` from a stand-in bd-content made of real pipeline runs, and the repository the owner names is a local bare repository put in the variable or secret whose name has REPO or REMOTE in it. No check sees GitHub run the schedule, the real D1 export, the real public data repository, or the push credential authorising the push: the owner has not chosen the repository or the credential.)
- not verified: 接着做 85 — the scheduled run does nothing until the owner has set it up. (Check 2 runs the same simulation with only the Cloudflare secrets set and proves no failed step, no wrangler call and no push. It reads `environment:` only for `production`, the one environment known to require the owner's review; it cannot see the protection rules GitHub holds for any other environment, nor whether GitHub disables or warns about a schedule.)
- not verified: The export contains nothing from the private database (#85), for the scheduled run. (Check 1 proves the run never calls wrangler on any database but bd-content and that no value or table of a stand-in bd-private is pushed; it plants one subscriber, one send and one delivery, not every value a real private database holds.)
- not verified: The content database can be rebuilt from an export (#85), for the scheduled run. (Check 3 rebuilds with the real `bun run restore` from what the simulated run pushed and compares tables, row counts, migrations and a marker with the stand-in D1 database; it does not rebuild a real D1 database or compare every value.)

## Request

> 432 合并了，接着做 85

## Project tests: pass

`bun test`

## Passed

### 1-scheduled-push.mjs: pass

Before, at the lock (1):
```
FAIL: no workflow in .github/workflows runs the export on a schedule (scheduled workflows: screens-nightly.yml, self-check.yml; none runs `bun run export`, scripts/export.ts or `d1 export`)
```
Now (0):
```
scheduled run of export.yml exported D1 bd-content (--remote) and pushed refs/heads/main to the repository the owner named, holding the production topics and nothing from bd-private
```

### 2-inert-until-set-up.mjs: pass

Before, at the lock (1):
```
FAIL: no workflow in .github/workflows runs the export on a schedule (scheduled workflows: screens-nightly.yml, self-check.yml; none runs `bun run export`, scripts/export.ts or `d1 export`)
```
Now (0):
```
with nothing set up, the scheduled run of export.yml succeeds (0 of 1 jobs ran) without calling Cloudflare or pushing anything
```

### 3-rebuild-from-scheduled-export.mjs: pass

Before, at the lock (1):
```
FAIL: no workflow in .github/workflows runs the export on a schedule (scheduled workflows: screens-nightly.yml, self-check.yml; none runs `bun run export`, scripts/export.ts or `d1 export`)
```
Now (0):
```
content database rebuilt with bun run restore from the export the schedule pushed (refs/heads/main): 25 tables with D1 bd-content's row counts, same migrations, marker topic present
```
