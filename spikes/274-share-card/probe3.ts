// Two fonts in one line under resvg: one chunk, several chunks, ligatures off. Throwaway.
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg as Native } from "@resvg/resvg-js";
import { initWasm, Resvg } from "@resvg/resvg-wasm";

await initWasm(readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm"));
const F = ["fraunces-900.ttf", "fraunces-900-ext.ttf", "noto-serif-sc-900-7946.ttf"].map((f) => `fonts/${f}`);
const t = (y: number, inner: string) => `<text x="10" y="${y}" font-size="40" font-weight="900" font-family="Fraunces">${inner}</text>`;
const X = "font-family='Fraunces Ext'";
const N = "font-family='Noto Serif SC'";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="420"><rect width="900" height="420" fill="#fff"/>
${t(50, `A one chunk: <tspan ${X}>Ł</tspan>ód<tspan ${X}>ź</tspan> end`)}
${t(110, `B own x: <tspan x="220" ${X}>Ł</tspan><tspan x="250">ód</tspan><tspan x="300" ${X}>ź</tspan><tspan x="330"> end</tspan>`)}
${t(170, `C one chunk 196 <tspan ${N}>浪尖</tspan> 196`)}
${t(230, `D own x 196 <tspan x="260" ${N}>浪尖</tspan><tspan x="350"> 196</tspan>`)}
${t(290, `<tspan ${X}>ŁŹź</tspan>`)}
</svg>`;
writeFileSync("out/probe3-wasm.png", new Resvg(svg, { font: { fontBuffers: F.map((f) => new Uint8Array(readFileSync(f))) } }).render().asPng());
writeFileSync("out/probe3-native.png", new Native(svg, { font: { loadSystemFonts: false, fontFiles: F } }).render().asPng());
