/** Fakes' first-run setup (#153), finished: the desk shows its tabs. */
import type { DeskActions } from "@bd/ports";

export const SETUP_DONE: Pick<
  DeskActions,
  "setup" | "setupSummaries" | "setupSources" | "startScan"
> = {
  setup: async () => ({
    finished: true,
    summaries: { choice: "none" },
    sources: true,
    firstScan: "done",
    keys: "file",
    presets: [],
    groups: [],
  }),
  setupSummaries: async () => ({ kind: "unknown" }),
  setupSources: async () => ({ kind: "ok" }),
  startScan: async () => ({ kind: "done" }),
};
