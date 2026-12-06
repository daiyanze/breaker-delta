# Launch gate (M6-01, #96)

Checked on 2026-12-06 against `develop` at `61594f57`.

The gate has four conditions. The owner took subscription (#81), drills
(#88) and export (#85) out of it on 2026-12-05 and 2026-12-06: they come
after M6. The owner also decided that the first two conditions are shown by
the simulated 14-day run (`bun scripts/simulate.ts`, #391); the official
instance's own 14 days are M7-01 (#392), after M6.

Only counts were read, from the simulated run's local `content.db`, never
fetched text.

| Condition | Result | Checked by |
| --- | --- | --- |
| 14 consecutive days on schedule | met (simulated run) | `bun scripts/simulate.ts`: 337 hourly runs in a row, every one `done`, from slot `20261117T1100` to `20261201T1100` (14 days) |
| Confirmed verdicts on the track record | met (simulated run) | After the simulated run, 2 verdicts confirmed by a person (`verdicts.status = 'confirmed'`, editor set); the local site's track record page (`/record`) shows the same 2 |
| Local mode on three platforms | met | The `quickstart` workflow passed on Linux, macOS and Windows: `docs/spikes/m5-platforms.md`, run https://github.com/daiyanze/breaker-delta/actions/runs/47600804935 (#92) |
| Front page and About page approved | met | The owner merged #400 on 2026-12-06, which was the approval of the first-screen line, the About copy and the front page's section intros (#66) |

## Not part of this gate

- The official instance's 14 days on schedule and its confirmed verdicts:
  M7-01 (#392). The production deploy is waiting for the owner's approval
  (#54).
- Subscription (#81), drills (#88) and export (#85): after M6.

## How to check it again

```sh
bun scripts/simulate.ts --data-dir /tmp/sim
sqlite3 /tmp/sim/content.db "SELECT count(*), sum(status = 'done') FROM runs"
sqlite3 /tmp/sim/content.db "SELECT count(*) FROM verdicts WHERE status = 'confirmed' AND editor IS NOT NULL"
```

The acceptance checks in `acceptance/launch-gate/` run the same and read
this file.
