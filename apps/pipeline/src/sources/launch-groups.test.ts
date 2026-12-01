import { describe, expect, test } from "bun:test";
import { ADAPTERS } from "./adapters/index.ts";
import { LAUNCH_GROUPS } from "./launch-groups.ts";

/** 2026-11-23 00:30 UTC: `github` and `wikipedia` put a date in their URL. */
const NOW = Date.UTC(2026, 10, 23, 0, 30);

describe("what is fetched", () => {
  test("every group's URLs are the committed ones", () => {
    const urls = Object.fromEntries(
      LAUNCH_GROUPS.map((group) => {
        const adapter = ADAPTERS[group.id];
        if (!adapter) throw new Error(`no adapter for ${group.id}`);
        return [group.id, adapter.urls(group, NOW)];
      }),
    );
    expect(Object.keys(urls)).toHaveLength(20);
    expect(urls).toMatchSnapshot();
  });
});
