import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import {
  CONFIGS,
  databaseId,
  databaseName,
  PRIVATE_BINDING,
  useDatabase,
  withDatabaseId,
} from "./use-database.ts";

const root = join(import.meta.dir, "..");
const NEW_ID = "0f1e2d3c-4b5a-4968-8776-655443322110";
const PRIVATE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const PRIVATE = { uuid: PRIVATE_ID, name: "bd-private" };

const list = (entries: unknown[]) => JSON.stringify(entries);
const real = async () =>
  Object.fromEntries(
    await Promise.all(
      CONFIGS.map(async (path) => [path, await Bun.file(join(root, path)).text()] as const),
    ),
  );

describe("databaseId reads wrangler d1 list --json", () => {
  test("takes the named database's uuid", () => {
    const out = list([
      { uuid: "11111111-2222-4333-8444-555555555555", name: "other" },
      { uuid: NEW_ID, name: "bd-content" },
    ]);
    expect(databaseId(out, "bd-content")).toBe(NEW_ID);
  });

  test("skips text before the list", () => {
    const out = `wrangler 4\n${list([{ uuid: NEW_ID, name: "bd-content" }])}`;
    expect(databaseId(out, "bd-content")).toBe(NEW_ID);
  });

  test("says to create the database when it is missing", () => {
    expect(() => databaseId(list([]), "bd-content")).toThrow("wrangler d1 create bd-content");
  });

  test("refuses input that is not a list", () => {
    expect(() => databaseId("Not logged in", "bd-content")).toThrow("no JSON list");
  });
});

describe("withDatabaseId on the real configs", () => {
  for (const path of CONFIGS) {
    test(`${path}: only the top-level DB ID changes`, async () => {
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
});

describe("useDatabase", () => {
  test("both real configs end up on the account's bd-content", async () => {
    const { name, id, texts } = useDatabase(
      await real(),
      list([{ uuid: NEW_ID, name: "bd-content" }, PRIVATE]),
    );
    expect([name, id]).toEqual(["bd-content", NEW_ID]);
    for (const text of Object.values(texts)) {
      expect(databaseName(text)).toBe("bd-content");
      expect(text).toContain(`"${NEW_ID}"`);
    }
  });

  test("the pipeline's private database gets the account's bd-private", async () => {
    const result = useDatabase(await real(), list([{ uuid: NEW_ID, name: "bd-content" }, PRIVATE]));
    expect(result.private).toEqual([{ name: "bd-private", id: PRIVATE_ID }]);
    const pipeline = result.texts["apps/pipeline/wrangler.jsonc"] ?? "";
    const config = Bun.JSONC.parse(pipeline) as {
      d1_databases: { binding: string; database_id: string }[];
    };
    expect(config.d1_databases.find((d) => d.binding === PRIVATE_BINDING)?.database_id).toBe(
      PRIVATE_ID,
    );
    expect(result.texts["apps/web/wrangler.jsonc"]).not.toContain(PRIVATE_ID);
  });

  test("says to create bd-private when the account has only bd-content", async () => {
    const configs = await real();
    expect(() => useDatabase(configs, list([{ uuid: NEW_ID, name: "bd-content" }]))).toThrow(
      "wrangler d1 create bd-private",
    );
  });

  test("a renamed database is looked up by its new name", async () => {
    const renamed = Object.fromEntries(
      Object.entries(await real()).map(([path, text]) => [
        path,
        text.replace('"database_name": "bd-content"', '"database_name": "my-news"'),
      ]),
    );
    const out = list([
      { uuid: "11111111-2222-4333-8444-555555555555", name: "bd-content" },
      { uuid: NEW_ID, name: "my-news" },
      PRIVATE,
    ]);
    const { name, id, texts } = useDatabase(renamed, out);
    expect([name, id]).toEqual(["my-news", NEW_ID]);
    for (const text of Object.values(texts)) expect(text).toContain(`"${NEW_ID}"`);
  });

  test("refuses configs that name different databases", async () => {
    const configs = await real();
    const [first, second] = CONFIGS;
    configs[second] = (configs[second] ?? "").replace(
      '"database_name": "bd-content"',
      '"database_name": "my-news"',
    );
    expect(() => useDatabase(configs, list([{ uuid: NEW_ID, name: "bd-content" }]))).toThrow(
      `${first} binds bd-content but ${second} binds my-news`,
    );
  });
});
