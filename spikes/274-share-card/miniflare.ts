// Runs a dry-run bundle in workerd through Miniflare, offline. Throwaway.
// bun miniflare.ts <bundle> png|time|memory
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { median } from "./median.ts";

const [bundle, mode] = process.argv.slice(2) as [string, string];
const dir = `out/cf/${bundle}`;
const type = (f: string) =>
  f.endsWith(".js") ? "ESModule" : f.endsWith(".wasm") ? "CompiledWasm" : "Data";
const files = readdirSync(dir).filter((f) => /\.(js|wasm|ttf|woff2)$/.test(f));
files.sort((a, b) => Number(b.endsWith(".js")) - Number(a.endsWith(".js")));
const start = async () => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      compatibilityDate: "2026-11-01",
      modules: files.map((f) => ({
        type: type(f),
        path: `./${f}`,
        contents: type(f) === "ESModule" ? readFileSync(`${dir}/${f}`, "utf8") : new Uint8Array(readFileSync(`${dir}/${f}`)),
      })) as never,
    }),
  );
  const url = await mf.ready;
  const get = async (q: string) => {
    const t = performance.now();
    const r = await fetch(`${url}?${q}`);
    const body = new Uint8Array(await r.arrayBuffer());
    if (!r.ok) throw new Error(`${r.status} ${new TextDecoder().decode(body).slice(0, 2000)}`);
    return { body, ms: performance.now() - t, mem: r.headers.get("x-wasm-mb") };
  };
  return { mf, get };
};
const cards = [["en", "7946"], ["zh", "3755"], ["zh", "7946"]] as const;

if (mode === "png") {
  const { mf, get } = await start();
  for (const card of ["en", "zh"])
    writeFileSync(`out/cf-${bundle.replace("-all", "")}-${card}.png`, (await get(`card=${card}&zh=7946`)).body);
  await mf.dispose();
}
if (mode === "time") {
  for (const [card, zh] of cards) {
    const cold: number[] = [];
    const bare: number[] = [];
    for (let i = 0; i < 15; i++) {
      const a = await start();
      bare.push((await a.get("n=0")).ms);
      await a.mf.dispose();
      const b = await start();
      cold.push((await b.get(`card=${card}&zh=${zh}`)).ms);
      await b.mf.dispose();
    }
    const { mf, get } = await start();
    const q = `card=${card}&zh=${zh}`;
    for (let i = 0; i < 10; i++) await get(q);
    const warm: number[] = [];
    const noop: number[] = [];
    for (let i = 0; i < 100; i++) {
      warm.push((await get(q)).ms);
      noop.push((await get("n=0")).ms);
    }
    const f = (a: number[]) => median(a).toFixed(1);
    console.log(`${bundle} ${card}-${zh} cold first request ${f(cold)} ms (bare first request ${f(bare)}), 15 runs | warm ${f(warm)} ms (noop ${f(noop)}), 100 runs`);
    await mf.dispose();
  }
}
if (mode === "memory") {
  for (const [card, zh] of cards)
    for (const free of ["1", "0"]) {
      const { mf, get } = await start();
      const m: string[] = [];
      for (const n of [1, 50, 100]) m.push(`+${n}: ${(await get(`card=${card}&zh=${zh}&n=${n}&free=${free}`)).mem}`);
      console.log(`${bundle} ${card}-${zh} free=${free} wasm MB ${m.join(" ")}`);
      await mf.dispose();
    }
}
