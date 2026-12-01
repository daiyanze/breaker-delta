// satori 0.32: characters no font has, and punctuation at the start of a line. Throwaway.
import { readFileSync, writeFileSync } from "node:fs";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import satori, { init } from "satori32/standalone";

await initWasm(readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm"));
await init(readFileSync("node_modules/satori32/yoga.wasm"));
const ab = (p: string) => new Uint8Array(readFileSync(`fonts/${p}.ttf`)).buffer as ArrayBuffer;
const row = (children: string, style: object = {}) => ({ type: "div", props: { style: { display: "flex", borderBottom: "1px solid #ccc", ...style }, children } });
const asked: string[] = [];
const svg = await satori(
  {
    type: "div",
    props: {
      style: { display: "flex", flexDirection: "column", background: "#fff", fontSize: 40, width: 700, height: 420, fontFamily: "Fraunces, 'Noto Serif SC'" },
      children: [row("3755: 港口 喆 焗 锂 镕 犇 髙"), row("一二三四五六七八九，十一二三四五六七八九。一二三", { width: 360 }), row("他说“一二三四五六”《七八九十一》二三", { width: 360 })],
    },
  } as never,
  {
    width: 700,
    height: 420,
    fonts: [{ name: "Fraunces", data: ab("fraunces-900"), weight: 900 }, { name: "Noto Serif SC", data: ab("noto-serif-sc-900-3755"), weight: 900 }],
    loadAdditionalAsset: async (code: string, seg: string) => {
      asked.push(`${code}:${seg}`);
      return [];
    },
  },
);
writeFileSync("out/probe4.png", new Resvg(svg).render().asPng());
console.log("loadAdditionalAsset asked for:", asked.join(" "));
