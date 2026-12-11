/** Desk writes a page can show purge the site's pages after them (ADR 0027, #545). */
import { describe, expect, test } from "bun:test";
import type { DeskEditor, PurgeRequest, SiteCache } from "@bd/ports";
import { createDeskActions, PAGE_WRITES } from "../src/core/desk.ts";
import { migratedDatabase, NOW } from "./helpers.ts";

const editor: DeskEditor = { id: "this-machine", method: "local" };

function setup(fail = false) {
  const { db } = migratedDatabase();
  const purged: PurgeRequest[] = [];
  const site: SiteCache = {
    purge: async (request) => {
      purged.push(request);
      if (fail) throw new Error("unreachable");
      return { purged: 0 };
    },
  };
  return { desk: createDeskActions(db, { now: () => NOW }, site), purged };
}

describe("desk writes purge the site's pages (ADR 0027)", () => {
  test("a settings change purges every page, after it is saved", async () => {
    const { desk, purged } = setup();
    const { version } = await desk.settings();
    const result = await desk.changeSettings(editor, { waveThreshold: 4 }, version);
    expect(result.kind).toBe("saved");
    expect(purged).toEqual([{ slot: "desk 2026-11-19T05:07:00.000Z", topicIds: [] }]);
    expect((await desk.settings()).current.waveThreshold).toBe(4);
  });

  test("a refused write purges too: a purge is never wrong, only spent", async () => {
    const { desk, purged } = setup();
    expect((await desk.renameTopic(editor, { topicId: "nope", name: "x" })).kind).toBe("unknown");
    expect(purged).toHaveLength(1);
  });

  test("a failed purge leaves the write's own answer", async () => {
    const { desk } = setup(true);
    const { version } = await desk.settings();
    expect((await desk.changeSettings(editor, { waveThreshold: 4 }, version)).kind).toBe("saved");
  });

  test("reads purge nothing", async () => {
    const { desk, purged } = setup();
    await desk.settings();
    await desk.sourceGroups();
    await desk.verdicts();
    await desk.summaries();
    expect(purged).toEqual([]);
  });

  test("every write it names is a desk action", () => {
    const { desk } = setup();
    for (const name of PAGE_WRITES) expect(typeof desk[name]).toBe("function");
  });
});
