// Glyphs missing from the first font, and variable axes. `bun probe2.ts`. Throwaway.
import { readFileSync, writeFileSync } from "node:fs";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import satori, { init } from "satori/standalone";

await initWasm(readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm"));
await init(readFileSync("node_modules/satori/layout.wasm"));
const b = (p: string) => new Uint8Array(readFileSync(`fonts/${p}`));
const F = ["fraunces-900.ttf", "fraunces-900-ext.ttf", "noto-serif-sc-900-7946.ttf"];
const row = (y: number, s: string, f = "Fraunces") => `<text x="10" y="${y}" font-size="40" font-family="${f}" font-weight="900">${s}</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420"><rect width="800" height="420" fill="#fff"/>
${row(50, "A Łukasz 196 fine")}
${row(110, "B Łódź 196")}
${row(170, "C 港口 OpenAI 196 浪尖", "Fraunces")}
${row(230, "D 港口 ź fi 196 浪尖", "Fraunces")}
${row(290, "E 港口 OpenAI 196 浪尖", "'Noto Serif SC ExtraLight'")}
${row(350, "F rare: 喆 焗 锂 镕 犇 鑫 髙", "'Noto Serif SC ExtraLight'")}
</svg>`;
writeFileSync("out/probe2-resvg.png", new Resvg(svg, { font: { fontBuffers: F.map(b) } }).render().asPng());

const ab = (p: string) => b(p).buffer as ArrayBuffer;
const el = (fontFamily: string, rows: [string, object][]) => ({
  type: "div",
  props: { style: { display: "flex", flexDirection: "column", background: "#fff", fontSize: 40, width: 800, height: 420, fontFamily }, children: rows.map(([children, style]) => ({ type: "div", props: { style, children } })) },
});
const s1 = await satori(
  el("Fraunces, 'Fraunces Ext', 'Noto Serif SC'", [["A Łukasz 196 fine", {}], ["B Łódź 196", {}], ["C 港口 OpenAI 196 浪尖", {}], ["D 港口 ź fi 196 浪尖", {}], ["F rare: 喆 焗 锂 镕 犇 鑫 髙", {}]]) as never,
  { width: 800, height: 420, fonts: [{ name: "Fraunces", data: ab(F[0]!), weight: 900 }, { name: "Fraunces Ext", data: ab(F[1]!), weight: 900 }, { name: "Noto Serif SC", data: ab(F[2]!), weight: 900 }] },
);
writeFileSync("out/probe2-satori.png", new Resvg(s1).render().asPng());
const vf = ab("fraunces-variable.ttf");
for (const declared of ["one weight", "per weight"] as const) {
  const s2 = await satori(
    el("Fraunces", [["weight 400 Harbour", { fontWeight: 400 }], ["weight 900 Harbour", { fontWeight: 900 }]]) as never,
    { width: 800, height: 420, fonts: declared === "one weight" ? [{ name: "Fraunces", data: vf }] : [{ name: "Fraunces", data: vf, weight: 400 }, { name: "Fraunces", data: vf, weight: 900 }] },
  );
  writeFileSync(`out/probe2-satori-var-${declared.replace(" ", "-")}.png`, new Resvg(s2).render().asPng());
}
// resvg: weight 400 asked of the variable file
writeFileSync("out/probe2-resvg-var.png", new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="120"><rect width="800" height="120" fill="#fff"/><text x="10" y="50" font-size="40" font-family="Fraunces" font-weight="400">weight 400 Harbour</text><text x="10" y="100" font-size="40" font-family="Fraunces" font-weight="900" style="font-variation-settings:'opsz' 144">weight 900 Harbour</text></svg>`, { font: { fontBuffers: [b("fraunces-variable.ttf")] } }).render().asPng());
