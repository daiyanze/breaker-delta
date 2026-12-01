// Writes the entry files (out/gen) for the size and speed builds. Throwaway.
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("out/gen", { recursive: true });
const LATIN = ["fraunces-900", "fraunces-900-ext", "fraunces-italic-400", "instrument-600"];
const sets: Record<string, string[]> = {
  none: [],
  latin: LATIN,
  zh3755: [...LATIN, "noto-serif-sc-900-3755", "noto-sans-sc-600-ui"],
  zh7946: [...LATIN, "noto-serif-sc-900-7946", "noto-sans-sc-600-ui"],
  all: [...LATIN, "noto-serif-sc-900-3755", "noto-serif-sc-900-7946", "noto-sans-sc-600-ui"],
};
const id = (n: string) => n.replaceAll("-", "_");
for (const [set, list] of Object.entries(sets))
  for (const ext of ["ttf", "woff2"]) {
    const bun = list.map((n) => `import ${id(n)} from "../../fonts/${n}.${ext}" with { type: "file" };`).join("\n");
    const pairs = list.map((n) => `"${n}": new Uint8Array(await Bun.file(${id(n)}).arrayBuffer())`).join(", ");
    writeFileSync(`out/gen/fonts-${set}-${ext}.bun.ts`, `${bun}\nexport const load = async (): Promise<Record<string, Uint8Array>> => ({ ${pairs} });\n`);
    const cf = list.map((n) => `import ${id(n)} from "../../fonts/${n}.${ext}";`).join("\n");
    writeFileSync(`out/gen/fonts-${set}-${ext}.cf.ts`, `${cf}\nexport const load = () => ({ ${list.map((n) => `"${n}": new Uint8Array(${id(n)})`).join(", ")} });\n`);
    for (const engine of ["resvg", "satori", "satoriloc", "satorihb", "satori32", "none"]) {
      const e = `${engine}-${set}-${ext}`;
      const sat = engine.startsWith("satori");
      const pkg = engine === "satori32" ? "satori32" : "satori";
      const layout = engine === "satori32" ? "yoga.wasm" : "layout.wasm";
      const shim = engine === "satoriloc" ? `import "../../shim-location.ts";\n` : engine === "satorihb" ? `import "../../shim-hb.ts";\n` : "";
      const none = engine === "none";
      const eng = none ? "" : `import * as E from "../../engines.ts";\n`;
      const satImp = (w: string) => (sat ? `import satori, { init } from "${pkg}/standalone";\nimport layout from ${w};\n` : "");
      writeFileSync(
        `out/gen/${e}.bun.ts`,
        none
          ? `import { load } from "./fonts-${set}-${ext}.bun.ts";\nconsole.log(Object.keys(await load()).length);\n`
          : `${eng}${satImp(`"${pkg}/${layout}" with { type: "file" }`)}import wasm from "@resvg/resvg-wasm/index_bg.wasm" with { type: "file" };
import { load } from "./fonts-${set}-${ext}.bun.ts";
import { run } from "../../bun-run.ts";
await run(async () => {
  const fonts = await load();
  await E.initResvg(new Uint8Array(await Bun.file(wasm).arrayBuffer()));
  ${sat ? "await init(new Uint8Array(await Bun.file(layout).arrayBuffer()));" : ""}
  return async (card, zh, free) => ${sat ? "E.drawSatori(satori, card, zh, fonts)" : "E.drawResvg(card, zh, fonts, free)"};
});\n`,
      );
      writeFileSync(
        `out/gen/${e}.cf.ts`,
        none
          ? `import { load } from "./fonts-${set}-${ext}.cf.ts";\nexport default { fetch() { return new Response(String(Object.keys(load()).length)); } };\n`
          : `${shim}${eng}${satImp(`"../../node_modules/${pkg}/${layout}"`)}import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import { load } from "./fonts-${set}-${ext}.cf.ts";
let ready;
export default { async fetch(req) {
  const q = new URL(req.url).searchParams;
  const n = Number(q.get("n") ?? 1);
  if (n === 0) return new Response("noop");
  ready ??= Promise.all([E.initResvg(wasm)${sat ? ", init(layout)" : ""}]);
  await ready;
  const fonts = load();
  E.opt.headline = q.get("h") ?? undefined;
  let png;
  for (let i = 0; i < n; i++) png = ${sat ? `await E.drawSatori(satori, q.get("card"), q.get("zh"), fonts)` : `E.drawResvg(q.get("card"), q.get("zh"), fonts, q.get("free") !== "0")`};
  return new Response(png, { headers: { "content-type": "image/png", "x-wasm-mb": JSON.stringify(E.memMB()) } });
} };\n`,
      );
    }
  }
