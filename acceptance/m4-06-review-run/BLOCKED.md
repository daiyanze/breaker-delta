# Blocked: m4-06-review-run

Both locked checks fail at setup, before the review step runs. Develop changed underneath them after the lock. The owner authorized replacing them (PR #356); checks `3-own-echoes-never-evidence.sh` and `4-too-little-evidence-undetermined.sh`, added with `onus lock --add`, cover the same two criteria.

## 1-own-echoes-not-evidence.sh

criterion: The system's own echoes are never used as evidence.
missing: the harness predates the required group fields. `acceptance/m4-06-review-run/harness.ts` (L78-85) builds source groups without `category` and `description`. Develop now requires both: `ListedGroup` in `apps/pipeline/src/sources/launch-groups.ts`, `source_facts.category` and `source_texts.description` NOT NULL in `packages/db/src/schema.ts`, and the sources step from #325 (`apps/pipeline/src/core/sources.ts`, `Object.entries(g.description)`) reads them. Run 1 fails with "step sources failed: TypeError: Object.entries requires that input parameter not be null or undefined", so the check never reaches the review.
tried: a throwaway edit to the harness adding a valid category and descriptions made the check pass (round-2 review, comment 7433841295); it was not kept, because a locked check cannot be changed. The replacement check `3-own-echoes-never-evidence.sh` covers the criterion.

## 2-too-little-evidence-undetermined.sh

criterion: With too little evidence the verdict is undetermined.
missing: the harness predates the required group fields. It shares `harness.ts` with check 1 and fails in run 1 at the same place (the sources step reads `g.description`, which the harness's groups do not have).
tried: the same throwaway harness edit made this check pass too; not kept, for the same reason. The replacement check `4-too-little-evidence-undetermined.sh` covers the criterion.
