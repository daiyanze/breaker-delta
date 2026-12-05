import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { CONFIGS, databaseId, withDatabaseId } from "./use-database.ts";

const root = join(import.meta.dir, "..");
const NEW_ID = "0f1e2d3c-4b5a-4968-8776-655443322110";

const list = (entries: unknown[]) => JSON.stringify(entries);

describe("databaseId reads wrangler d1 list --json", () => {
  test("takes bd-content's uuid", () => {
    const out = list([
      { uuid: "11111111-2222-4333-8444-555555555555", name: "other" },
      { uuid: NEW_ID, name: "bd-content" },
    ]);
    expect(databaseId(out)).toBe(NEW_ID);
  });

  test("skips text before the list", () => {
    expect(databaseId(`wrangler 4\n${list([{ uuid: NEW_ID, name: "bd-content" }])}`)).toBe(NEW_ID);
  });

  test("says to create the database when it is missing", () => {
    expect(() => databaseId(list([]))).toThrow("wrangler d1 create bd-content");
  });

  test("refuses input that is not a list", () => {
    expect(() => databaseId("Not logged in")).toThrow("no JSON list");
  });
});

describe("withDatabaseId on the real configs", () => {
  for (const path of CONFIGS) {
    test(`${path}: only the top-level bd-content ID changes`, async () => {
      const text = await Bun.file(join(root, path)).text();
      const before = Bun.JSONC.parse(text) as {
        d1_databases: { database_name: string; database_id: string }[];
        previews: unknown;
      };
      const next = withDatabaseId(text, NEW_ID);
      const after = Bun.JSONC.parse(next) as typeof before;
      expect(after.d1_databases[0]?.database_id).toBe(NEW_ID);
      expect(after.previews).toEqual(before.previews);
      expect({ ...after, d1_databases: before.d1_databases }).toEqual(before);
      // Comments stay: one line differs.
      const changed = next.split("\n").filter((line, i) => line !== text.split("\n")[i]);
      expect(changed).toHaveLength(1);
      expect(withDatabaseId(next, NEW_ID)).toBe(next);
    });
  }

  test("both Workers bind the same database before and after", async () => {
    const ids = await Promise.all(
      CONFIGS.map(async (path) => {
        const text = withDatabaseId(await Bun.file(join(root, path)).text(), NEW_ID);
        return (Bun.JSONC.parse(text) as { d1_databases: { database_id: string }[] })
          .d1_databases[0]?.database_id;
      }),
    );
    expect(ids).toEqual([NEW_ID, NEW_ID]);
  });
});
