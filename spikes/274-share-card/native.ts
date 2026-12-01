// The native module in a compiled executable. `native <en|zh> <out.png>`. Throwaway.
import { Resvg } from "@resvg/resvg-js";
import a from "./fonts/fraunces-900.ttf" with { type: "file" };
import b from "./fonts/fraunces-900-ext.ttf" with { type: "file" };
import c from "./fonts/fraunces-italic-400.ttf" with { type: "file" };
import d from "./fonts/instrument-600.ttf" with { type: "file" };
import e from "./fonts/noto-serif-sc-900-7946.ttf" with { type: "file" };
import f from "./fonts/noto-sans-sc-600-ui.ttf" with { type: "file" };
import { type Card, svgCard } from "./card.ts";
import { median } from "./median.ts";

const [card, out, mode] = process.argv.slice(2) as [Card, string, string];
const embedded = [a, b, c, d, e, f];
console.log("embedded path:", a);
let files = embedded;
if (mode === "temp") {
  const dir = process.env.SPIKE_TMP!;
  files = [];
  for (const [i, p] of embedded.entries()) {
    await Bun.write(`${dir}/f${i}.ttf`, Bun.file(p));
    files.push(`${dir}/f${i}.ttf`);
  }
}
const draw = () =>
  new Resvg(svgCard(card), { font: { loadSystemFonts: false, fontFiles: files } }).render().asPng();
const t0 = performance.now();
const png = draw();
const first = performance.now() - t0;
await Bun.write(out, png);
const ts: number[] = [];
for (let i = 0; i < 100; i++) {
  const t = performance.now();
  draw();
  ts.push(performance.now() - t);
}
console.log(JSON.stringify({ first, median: median(ts), png: png.length }));
