// Bun's PNG against workerd's, for each engine, font format and card. Throwaway.
import { readFileSync } from "node:fs";
import { decode } from "fast-png";
import pixelmatch from "pixelmatch";

for (const [e, w = e] of [["resvg-ttf"], ["resvg-woff2"], ["satori-ttf", "satorihb-ttf"], ["satori-woff2", "satorihb-woff2"], ["satori32-ttf"]] as [string, string?][])
  for (const c of ["en", "zh"]) {
    const a = readFileSync(`out/bun-${e}-${c}.png`);
    const b = readFileSync(`out/cf-${w}-${c}.png`);
    const A = decode(a);
    const B = decode(b);
    const diff = pixelmatch(new Uint8Array(A.data), new Uint8Array(B.data), undefined as never, A.width, A.height, { threshold: 0, includeAA: true });
    console.log(`${e} ${c}: bun ${A.width}x${A.height} ${a.length} B, workerd ${B.width}x${B.height} ${b.length} B, bytes equal ${a.equals(b)}, different pixels ${diff}`);
  }
