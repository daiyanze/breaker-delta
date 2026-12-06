# Evidence: export

**pass** · 2 of 2 checks pass · head 10314909 · plan bc910b2 · lock 9044bb2ef382
2026-12-06T12:10:26.764Z · onus 0.10.0 · node v26.7.0 · runtime unknown · model unknown

## No check proves these

- not verified: Export the content database by table allow-list and push it to the public data repository. (Checks 1 and 2 run the real `bun run export` on a local-mode data folder and read back what it pushed, but the push goes to a local bare repository standing in for the public data repository. No check sees the real repository, the credential that authorises the push, or where the push runs (a GitHub Actions job, the local agent or the Worker); the issue's comments say the owner has not chosen these. No check sees that the export is chosen by an allow-list of tables rather than some other rule: check 1 proves only that private tables and values stay out.)
- not verified: The export contains nothing from the private database. (Check 1 proves it for local mode: the export of a data folder that holds `private.sqlite` next to `content.db`. It does not run an export on Cloudflare, where the private database is the D1 database bd-private, and it plants one subscriber, one send and one delivery, so it proves those values and tables stay out, not every value a real private database could hold.)
- not verified: The content database can be rebuilt from an export. (Check 2 rebuilds with the real `bun run restore` and compares the schema and every page and API answer the local site serves. It does not compare every row of every table: rows the site never shows, such as run internals or model usage, may be left out of the export if the owner's allow-list leaves them out. It does not rebuild a D1 database.)
- not covered: `bun run check` passes (it passes today, so a check for it cannot fail first; onus verify runs it separately)
- not covered: Rule changes are tested
- not covered: No invariant in `CLAUDE.md` is broken

## Request

> # [M4-12] ExportWorkflow
> 
> ## Summary
> Export the content database by table allow-list and push it to the public data repository.
> 
> ## Acceptance criteria
> - [ ] The export contains nothing from the private database.
> - [ ] The content database can be rebuilt from an export.
> 
> ## Depends on
> M1-01, M0-13
> 
> ## Definition of done
> - [ ] Acceptance criteria met
> - [ ] `bun run check` passes
> - [ ] Rule changes are tested
> - [ ] No invariant in `CLAUDE.md` is broken
> 
> Size: M (rough estimate). Owner: Can be implemented by Claude; the owner reviews and merges.

## Project tests: pass

`bun test`

## Passed

### 1-no-private-data.mjs: pass

Before, at the lock (1):
```
FAIL: bun run export exited 1: error: Script not found "export"
```
Now (0):
```
export pushed 1 branch(es), 24 objects, with the content (topic ggml-org-llama-cpp-text-19) and no value or table of the private database
```

### 2-rebuild-from-export.mjs: pass

Before, at the lock (1):
```
FAIL: bun run export exited 1: error: Script not found "export"
```
Now (0):
```
content database rebuilt from the pushed export (refs/heads/main): same tables, columns and migrations, and the site serves the same 105 pages and API answers (2 topic pages)
```
