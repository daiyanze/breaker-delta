/** Fakes' first-run setup (#153), finished: the desk shows its tabs. */
import type { DeskActions } from "@bd/ports";

export const SETUP_DONE: Pick<
  DeskActions,
  "setup" | "setupName" | "setupSummaries" | "useDefaultChains" | "setupSources" | "startScan"
> = {
  setup: async () => ({
    finished: true,
    name: "The Harbour Post",
    summaries: { choice: "none" },
    chains: [],
    sources: true,
    firstScan: "done",
    keys: "file",
    presets: [],
    groups: [],
  }),
  setupName: async () => ({ kind: "ok" }),
  setupSummaries: async () => ({ kind: "unknown" }),
  useDefaultChains: async () => ({ kind: "unchanged" }),
  setupSources: async () => ({ kind: "ok" }),
  startScan: async () => ({ kind: "done" }),
};
