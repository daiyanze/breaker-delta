// Criterion: On expiry the address is not kept; after sending again the page says "Sent" (the UI half: a Sent state).
// Runs sent.ts with Bun from the repository root; see that file for what it proves.
import { run } from "./run.mjs";

run("sent.ts");
