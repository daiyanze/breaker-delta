// Makes the static font files the engines load, from the site's own woff2 files
// (apps/web/public/fonts) and the Noto packages. Output: fonts/. Throwaway.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import fontverter from "fontverter";
import subsetFont from "subset-font";
import { gb2312 } from "./gb2312.ts";

const SITE = "../../apps/web/public/fonts";
const NOTO = "node_modules/@fontsource";
mkdirSync("fonts", { recursive: true });

/**
 * Rewrites the name table: instancing and Google's slicing leave family names like
 * "Noto Serif SC ExtraLight Black", and the Latin and Latin-ext files share one name.
 */
function rename(sfnt: Uint8Array, family: string): Uint8Array {
  const src = Buffer.from(sfnt);
  const enc = (s: string) => Buffer.from(s, "utf16le").swap16();
  const recs = ([[1, family], [2, "Regular"], [4, family], [6, family.replaceAll(" ", "")]] as const).map(([id, s]) => [id, enc(s)] as const);
  const head = Buffer.alloc(6 + recs.length * 12);
  head.writeUInt16BE(recs.length, 2);
  head.writeUInt16BE(head.length, 4);
  let off = 0;
  recs.forEach(([id, b], i) => {
    [3, 1, 0x409, id, b.length, off].forEach((v, k) => void head.writeUInt16BE(v, 6 + i * 12 + k * 2));
    off += b.length;
  });
  const name = Buffer.concat([head, ...recs.map((r) => r[1])]);
  const n = src.readUInt16BE(4);
  const dir = Buffer.from(src.subarray(0, 12 + n * 16));
  const parts: Buffer[] = [];
  let at = dir.length;
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    const tag = src.toString("latin1", o, o + 4);
    const s = src.readUInt32BE(o + 8);
    const body = tag === "name" ? name : src.subarray(s, s + src.readUInt32BE(o + 12));
    dir.writeUInt32BE(at, o + 8);
    dir.writeUInt32BE(body.length, o + 12); // checksums are left stale: no reader here checks them
    const pad = Buffer.alloc((4 - (body.length % 4)) % 4);
    parts.push(body, pad);
    at += body.length + pad.length;
  }
  return Buffer.concat([dir, ...parts]);
}
const family = (n: string) =>
  n.startsWith("noto-serif") ? "Noto Serif SC" : n.startsWith("noto-sans") ? "Noto Sans SC" : n.endsWith("-ext") ? "Fraunces Ext" : n.startsWith("fraunces") ? "Fraunces" : "Instrument Sans";

async function out(name: string, raw: Uint8Array) {
  const sfnt = rename(raw, family(name));
  writeFileSync(`fonts/${name}.ttf`, sfnt);
  writeFileSync(`fonts/${name}.woff2`, await fontverter.convert(Buffer.from(sfnt), "woff2"));
  const g = Bun.gzipSync(new Uint8Array(sfnt)).length;
  const w2 = statSync(`fonts/${name}.woff2`).size;
  console.log(`${name}: ttf ${sfnt.length}, ttf gzip ${g}, woff2 ${w2}`);
}
async function instance(name: string, file: string, axes: Record<string, number>) {
  const buf = readFileSync(`${SITE}/${file}`);
  const t = performance.now();
  const s = await subsetFont(buf, undefined as unknown as string, {
    keepAllGlyphs: true,
    targetFormat: "sfnt",
    variationAxes: axes,
  } as never);
  console.log(`  (${file} -> static in ${(performance.now() - t).toFixed(0)} ms)`);
  await out(name, s);
}

// Control: the site's variable file, only unpacked from woff2.
await out("fraunces-variable", await fontverter.convert(readFileSync(`${SITE}/fraunces-latin.woff2`), "sfnt"));

await instance("fraunces-900", "fraunces-latin.woff2", { wght: 900, opsz: 72 });
await instance("fraunces-900-ext", "fraunces-latin-ext.woff2", { wght: 900, opsz: 72 });
await instance("fraunces-italic-400", "fraunces-italic-latin.woff2", { wght: 400, opsz: 26 });
await instance("instrument-600", "instrument-sans-latin.woff2", { wght: 600 });

// Chinese: the site ships none. Google's Noto, from npm.
const serif = readFileSync(`${NOTO}/noto-serif-sc/files/noto-serif-sc-chinese-simplified-900-normal.woff2`);
const sans = readFileSync(`${NOTO}/noto-sans-sc/files/noto-sans-sc-chinese-simplified-600-normal.woff2`);
await out("noto-serif-sc-900-7946", await fontverter.convert(serif, "sfnt"));
await out("noto-sans-sc-600-7946", await fontverter.convert(sans, "sfnt"));
// GB 2312 level 1 (3755 common characters) plus CJK punctuation.
const level1 = String.fromCodePoint(...gb2312().slice(0, 3755));
const punct = "，。、；：？！“”‘’（）《》【】—…·";
const sub = { targetFormat: "sfnt" as const };
await out("noto-serif-sc-900-3755", await subsetFont(serif, level1 + punct, sub));
await out("noto-sans-sc-600-3755", await subsetFont(sans, level1 + punct, sub));
// The sans line on a card holds a fixed vocabulary (edition, sources, echoes).
await out("noto-sans-sc-600-ui", await subsetFont(sans, "个来源条回响版月日年第最高浪尖时间此刻的前半后" + punct, sub));
