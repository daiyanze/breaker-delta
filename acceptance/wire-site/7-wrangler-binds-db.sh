#!/usr/bin/env bash
# Criterion 7 (the writer's file has 10 tests today; the new one makes 11): bd-web binds DB to bd-pipeline's database; its previews bind nothing.
set -uo pipefail
. acceptance/wire-site/lib.sh
if ! bun -e '
const read = async (p) => Bun.JSONC.parse(await Bun.file(p).text());
const web = await read("apps/web/wrangler.jsonc");
const pipe = await read("apps/pipeline/wrangler.jsonc");
const p = (pipe.d1_databases ?? []).find((d) => d.binding === "DB");
const w = (web.d1_databases ?? []).filter((d) => d.binding === "DB");
const fail = (m) => { console.error("FAIL: " + m); process.exit(1); };
if (!p) fail("bd-pipeline binds no DB");
if (w.length !== 1) fail(`apps/web/wrangler.jsonc binds DB ${w.length} times: ${JSON.stringify(web.d1_databases ?? null)}`);
if (w[0].database_name !== p.database_name || w[0].database_id !== p.database_id)
  fail(`bd-web DB is ${w[0].database_name}/${w[0].database_id}, not ${p.database_name}/${p.database_id}`);
const previews = web.previews ?? {};
for (const k of Object.keys(previews)) {
  const v = previews[k];
  const empty = v == null || (Array.isArray(v) ? v.length === 0 : typeof v === "object" ? Object.keys(v).length === 0 : false);
  if (!empty) fail(`bd-web previews.${k} binds ${JSON.stringify(v)}`);
}
'; then exit 1; fi
writer_test scripts/wrangler-previews.test.ts "" 11
echo "PASS: apps/web/wrangler.jsonc binds DB at the top level to bd-pipeline's database ($(bun -e 'console.log(Bun.JSONC.parse(await Bun.file("apps/pipeline/wrangler.jsonc").text()).d1_databases[0].database_name)')) and its previews block binds nothing; scripts/wrangler-previews.test.ts passes"
