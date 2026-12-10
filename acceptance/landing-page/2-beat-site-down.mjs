// Criterion: the page still works when bd-web is unavailable.
// Runs down.ts with Bun from the repository root; see that file for what it measures.
import { run } from "./run.mjs";

run("down.ts");
