import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { previewViolations } from "./wrangler-previews.ts";

const root = join(import.meta.dir, "..");
interface D1 {
  binding: string;
  database_name: string;
  database_id: string;
}
/** The parts of a wrangler config these tests read. */
interface Wrangler {
  main?: string;
  d1_databases: [D1];
  previews: { d1_databases: [D1]; r2_buckets: unknown[] };
}
async function read(path: string) {
  return Bun.JSONC.parse(await Bun.file(join(root, path)).text()) as Wrangler;
}

const pipeline = await read("apps/pipeline/wrangler.jsonc");
const web = await read("apps/web/wrangler.jsonc");
const previewDb = await read("apps/pipeline/wrangler.preview-db.jsonc");
const landing = await read("apps/landing/wrangler.jsonc");

describe("the landing Worker binds no database, bucket or route (ADR 0026, section 2; #479)", () => {
  test("apps/landing/wrangler.jsonc has no D1, R2, KV, routes or custom domain, in production or previews", async () => {
    const landing = Bun.JSONC.parse(
      await Bun.file(join(root, "apps/landing/wrangler.jsonc")).text(),
    ) as Record<string, unknown> & { previews?: Record<string, unknown> };
    expect(landing.name).toBe("bd-landing");
    for (const config of [landing, landing.previews ?? {}]) {
      for (const key of ["d1_databases", "r2_buckets", "kv_namespaces", "routes", "route"]) {
        expect({ key, value: config[key] }).toEqual({ key, value: undefined });
      }
    }
  });
});

describe("the docs Worker binds nothing and has no route (ADR 0028, section 2; #561)", () => {
  test("apps/docs/wrangler.jsonc has no D1, R2, KV, service, routes or custom domain, in production or previews", async () => {
    const docs = Bun.JSONC.parse(
      await Bun.file(join(root, "apps/docs/wrangler.jsonc")).text(),
    ) as Record<string, unknown> & { previews?: Record<string, unknown> };
    expect(docs.name).toBe("bd-docs");
    for (const config of [docs, docs.previews ?? {}]) {
      for (const key of [
        "d1_databases",
        "r2_buckets",
        "kv_namespaces",
        "services",
        "routes",
        "route",
      ]) {
        expect({ key, value: config[key] }).toEqual({ key, value: undefined });
      }
    }
  });
});

describe("every live beat's site is bound in the landing Worker (ADR 0026 section 4, #481)", () => {
  test("each live beat's bindings.site is a service binding to bd-web", async () => {
    const { BEATS, liveBeats } = await import("../apps/landing/src/core/beats.ts");
    const landing = Bun.JSONC.parse(
      await Bun.file(join(root, "apps/landing/wrangler.jsonc")).text(),
    ) as { services?: { binding: string; service: string }[] };
    const bound = new Map((landing.services ?? []).map((s) => [s.binding, s.service] as const));
    for (const beat of liveBeats(BEATS)) {
      expect({ beat: beat.slug, service: bound.get(beat.bindings.site) }).toEqual({
        beat: beat.slug,
        service: "bd-web",
      });
    }
  });
});

describe("previews bind preview resources only (#11)", () => {
  test("the real configs pass", () => {
    expect(previewViolations({ pipeline, web, landing })).toEqual([]);
  });

  test("a landing preview binds nothing, so it reaches no beat and subscribes no one (#492)", () => {
    expect(Object.keys(landing.previews)).toEqual([]);
    const previews = { services: [{ binding: "AI_TECH_SITE", service: "bd-web" }] };
    expect(previewViolations({ pipeline, web, landing: { ...landing, previews } })).toContain(
      "landing: previews binds production resource service=bd-web",
    );
  });

  test("the pipeline preview binds DB and BLOBS to preview resources", () => {
    expect(pipeline.previews.d1_databases.map((d) => d.binding)).toEqual(["DB"]);
    expect(pipeline.previews.r2_buckets).toEqual([
      { binding: "BLOBS", bucket_name: "bd-blobs-preview" },
    ]);
  });

  test("migrations go to the same preview database the previews bind", () => {
    const [db] = previewDb.d1_databases;
    expect(db).toMatchObject(pipeline.previews.d1_databases[0]);
    expect(db.database_name).toBe("bd-content-preview");
    expect(previewDb.main).toBeUndefined();
  });

  test("bd-web binds DB to the database bd-pipeline binds, and its previews to the preview database (#327, #248)", () => {
    const [db] = (web as { d1_databases?: D1[] }).d1_databases ?? [];
    expect(web.d1_databases).toHaveLength(1);
    expect(db).toMatchObject({
      binding: "DB",
      database_name: pipeline.d1_databases[0].database_name,
      database_id: pipeline.d1_databases[0].database_id,
    });
    // Previews read the preview content database the preview workflow seeds,
    // the one bd-pipeline's previews bind, and nothing else (#248).
    expect(web.previews).toEqual({
      d1_databases: [
        {
          binding: "DB",
          database_name: previewDb.d1_databases[0].database_name,
          database_id: previewDb.d1_databases[0].database_id,
        },
      ],
    } as Wrangler["previews"]);
  });

  // L7: a violation in each place the rule covers is reported.
  const planted: [string, object][] = [
    ["production D1 by name", { d1_databases: [{ binding: "DB", database_name: "bd-content" }] }],
    [
      "production D1 by id",
      { d1_databases: [{ binding: "DB", database_id: pipeline.d1_databases[0].database_id }] },
    ],
    ["production bucket", { r2_buckets: [{ binding: "BLOBS", bucket_name: "bd-blobs" }] }],
    ["non-preview name", { d1_databases: [{ binding: "P", database_name: "bd-private" }] }],
    ["service to production", { services: [{ binding: "PIPE", service: "bd-pipeline" }] }],
    [
      "binding into production code",
      {
        durable_objects: { bindings: [{ name: "D", class_name: "C", script_name: "bd-pipeline" }] },
      },
    ],
    ["triggers", { triggers: { crons: ["* * * * *"] } }],
  ];
  for (const [what, previews] of planted) {
    test(`reports ${what}`, () => {
      expect(previewViolations({ pipeline, web: { ...web, previews } }).length).toBeGreaterThan(0);
      expect(
        previewViolations({ pipeline: { ...pipeline, previews }, web }).length,
      ).toBeGreaterThan(0);
    });
  }
});
