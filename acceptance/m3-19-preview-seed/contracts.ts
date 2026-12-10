/**
 * Criterion 2: "The seeded data passes the read contracts in #162, read
 * through the query layer (#57)." The seed, loaded into a fresh preview
 * database (preview.ts), read through the binding the web Worker reads
 * (`DB`) as its preview gets it, by the database query layer the Worker uses
 * (`createDatabaseLayer`), with the contract checks of `@bd/fixtures`
 * probed with every key the seed holds. The seed must hold a latest edition
 * there, so an empty read cannot pass.
 */

import { createDatabaseLayer } from "../../apps/web/src/queries/index.ts";
import { SettingsSchema } from "../../packages/contracts/src/index.ts";
import { d1Database } from "../../packages/db/src/d1/index.ts";
import { readContractChecks } from "../../packages/fixtures/src/contract.ts";
import { bootPreview, type Preview, seededDb } from "./preview.ts";

const problems: string[] = [];
let passed = 0;
let preview: Preview | undefined;
try {
  preview = await bootPreview();
  const { sqlite, env, d1 } = preview;
  const bound = d1.find((e) => e.binding === "DB");
  if (bound?.database_id !== seededDb.database_id || env.DB === undefined) {
    throw new Error(
      `the web preview's DB binding does not reach the seeded database ${seededDb.database_name}` +
        ` (previews binds: ${JSON.stringify(d1.map((e) => `${e.binding}=${e.database_name}`))})`,
    );
  }
  const vars = env as { MODEL_DRIVER?: string };
  const { queries: q } = createDatabaseLayer({
    db: d1Database(env.DB as D1Database),
    clock: { now: Date.now },
    writerOutsideSettings: (vars.MODEL_DRIVER ?? "") !== "",
  });
  const column = (sql: string) =>
    sqlite
      .query(sql)
      .values()
      .map(([v]) => String(v));
  const slugs = column("SELECT slug FROM topics WHERE state <> 'echo' AND merged_into IS NULL");
  const latest = await q.edition();
  if (latest === null)
    problems.push("edition() is null: the seeded preview has no edition to read");
  const list = await q.editionList();
  const langs = ["en", "zh", "ja"] as const;
  const probes = {
    editionDays: SettingsSchema.parse({}).editionDays,
    slots: column("SELECT slot FROM runs WHERE finished_at IS NOT NULL"),
    days: (list?.days ?? []).map((d) => d.day),
    slugs,
    groupIds: (await q.sources()).groups.map((g) => g.id),
    queries: ["text", "a"],
    shareCards: slugs.flatMap((slug) =>
      langs.map((lang) => ({ kind: "topic" as const, slug, lang })),
    ),
  };
  for (const check of readContractChecks(q, probes)) {
    try {
      check.schema.parse(await check.run());
      passed++;
    } catch (err) {
      const issue = (err as { issues?: { path: unknown[]; message: string }[] }).issues?.[0];
      const why = issue
        ? `${issue.path.join(".") || "value"}: ${issue.message}`
        : (err as Error).message;
      problems.push(`${check.name}: ${why.slice(0, 160)}`);
    }
  }
  if (problems.length === 0) {
    console.log(
      `the seed read through the web preview's DB binding and the query layer passes all ${passed} read contract checks (${slugs.length} waves, ${probes.slots.length} runs)`,
    );
  }
} catch (err) {
  problems.push((err as Error).message);
} finally {
  preview?.close();
}
if (problems.length > 0) {
  console.log(`FAIL: ${problems.join(" | ")}`);
  process.exit(1);
}
