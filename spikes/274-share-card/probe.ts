// What each engine does with each kind of font file. `bun probe.ts`. Throwaway.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Resvg as Native } from "@resvg/resvg-js";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import satori, { init } from "satori/standalone";
import { satoriCard, svgCard } from "./card.ts";

mkdirSync("out", { recursive: true });
await initWasm(readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm"));
await init(readFileSync("node_modules/satori/layout.wasm"));
const SITE = "../../apps/web/public/fonts";
const b = (p: string) => new Uint8Array(readFileSync(p));
const sample = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="80"><rect width="600" height="80" fill="#fff"/><text x="10" y="55" font-size="48" font-family="Fraunces" font-weight="900">Harbour 196 Łódź</text></svg>`;
const ink = (px: Uint8Array) => {
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i]! < 128) n++;
  return n;
};
const sets: Record<string, string[]> = {
  "site woff2 (variable)": [`${SITE}/fraunces-latin.woff2`],
  "variable ttf": ["fonts/fraunces-variable.ttf"],
  "static woff2": ["fonts/fraunces-900.woff2"],
  "static ttf": ["fonts/fraunces-900.ttf"],
  "static ttf + ext ttf": ["fonts/fraunces-900.ttf", "fonts/fraunces-900-ext.ttf"],
  "no font": [],
};
let i = 0;
for (const [name, files] of Object.entries(sets)) {
  i++;
  try {
    const r = new Resvg(sample, { font: { fontBuffers: files.map(b), defaultFontFamily: "Fraunces" } }).render();
    writeFileSync(`out/probe-wasm-${i}.png`, r.asPng());
    console.log("resvg-wasm |", name, "| dark pixels", ink(r.pixels));
  } catch (e) {
    console.log("resvg-wasm |", name, "| ERROR", String(e));
  }
  try {
    const r = new Native(sample, { font: { loadSystemFonts: false, fontFiles: files, defaultFontFamily: "Fraunces" } }).render();
    writeFileSync(`out/probe-native-${i}.png`, r.asPng());
    console.log("resvg-js   |", name, "| dark pixels", ink(r.pixels));
  } catch (e) {
    console.log("resvg-js   |", name, "| ERROR", String(e));
  }
  if (!files.length) continue;
  try {
    const svg = await satori({ type: "div", props: { style: { display: "flex", fontFamily: "Fraunces", fontSize: 48 }, children: "Harbour 196" } } as never, {
      width: 600,
      height: 80,
      fonts: files.map((f) => ({ name: "Fraunces", data: b(f).buffer as ArrayBuffer, weight: 900 as const })),
    });
    const r = new Resvg(svg).render();
    writeFileSync(`out/probe-satori-${i}.png`, r.asPng());
    console.log("satori     |", name, "| dark pixels", ink(r.pixels));
  } catch (e) {
    console.log("satori     |", name, "| ERROR", String(e));
  }
}
// Full cards, quick look.
for (const card of ["en", "zh"] as const) {
  const files = ["fraunces-900", "fraunces-900-ext", "fraunces-italic-400", "instrument-600", "noto-serif-sc-900-7946", "noto-sans-sc-600-ui"].map((f) => `fonts/${f}.ttf`);
  writeFileSync(`out/probe-card-${card}.png`, new Resvg(svgCard(card), { font: { fontBuffers: files.map(b) } }).render().asPng());
  try {
    const f = (name: string, file: string, weight: 400 | 600 | 900, style: "normal" | "italic" = "normal") => ({ name, data: b(`fonts/${file}.ttf`).buffer as ArrayBuffer, weight, style });
    const svg = await satori(satoriCard(card) as never, {
      width: 1200,
      height: 630,
      fonts: [f("Fraunces", "fraunces-900", 900), f("Fraunces", "fraunces-900-ext", 900), f("Fraunces", "fraunces-italic-400", 400, "italic"), f("Instrument Sans", "instrument-600", 600), f("Noto Serif SC", "noto-serif-sc-900-7946", 900), f("Noto Sans SC", "noto-sans-sc-600-ui", 600)],
    });
    writeFileSync(`out/probe-satori-card-${card}.png`, new Resvg(svg).render().asPng());
    console.log("satori card", card, "svg bytes", svg.length);
  } catch (e) {
    console.log("satori card", card, "ERROR", String(e));
  }
}
