// Prints tables, fvar axes, name and cmap size of each font given. Throwaway.
import { readFileSync } from "node:fs";
import fontverter from "fontverter";
import { gb2312 } from "./gb2312.ts";

const NAMES = [1, 2, 16, 17];
for (const p of process.argv.slice(2)) {
  const raw = readFileSync(p);
  const sf = Buffer.from(await fontverter.convert(raw, "sfnt"));
  const t: Record<string, [number, number]> = {};
  for (let i = 0; i < sf.readUInt16BE(4); i++) {
    const o = 12 + i * 16;
    t[sf.toString("latin1", o, o + 4)] = [sf.readUInt32BE(o + 8), sf.readUInt32BE(o + 12)];
  }
  const axes: string[] = [];
  if (t.fvar) {
    const o = t.fvar[0];
    const a = o + sf.readUInt16BE(o + 4);
    for (let i = 0; i < sf.readUInt16BE(o + 8); i++) {
      const x = a + i * sf.readUInt16BE(o + 10);
      const v = [4, 8, 12].map((d) => sf.readInt32BE(x + d) / 65536).join("/");
      axes.push(`${sf.toString("latin1", x, x + 4)} ${v}`);
    }
  }
  const set = new Set<number>();
  const cm = t.cmap![0];
  for (let i = 0; i < sf.readUInt16BE(cm + 2); i++) {
    const st = cm + sf.readUInt32BE(cm + 4 + i * 8 + 4);
    const f = sf.readUInt16BE(st);
    if (f === 12)
      for (let g = 0; g < sf.readUInt32BE(st + 12); g++) {
        const x = st + 16 + g * 12;
        for (let c = sf.readUInt32BE(x); c <= sf.readUInt32BE(x + 4); c++) set.add(c);
      }
    if (f === 4) {
      const sc = sf.readUInt16BE(st + 6) / 2;
      for (let k = 0; k < sc; k++) {
        const e = sf.readUInt16BE(st + 14 + k * 2);
        const b = sf.readUInt16BE(st + 16 + sc * 2 + k * 2);
        if (b !== 0xffff) for (let c = b; c <= e; c++) set.add(c);
      }
    }
  }
  const nm = t.name![0];
  const so = nm + sf.readUInt16BE(nm + 4);
  let fam = "";
  for (let i = 0; i < sf.readUInt16BE(nm + 2); i++) {
    const r = nm + 6 + i * 12;
    const id = sf.readUInt16BE(r + 6);
    if (sf.readUInt16BE(r) !== 3 || !NAMES.includes(id)) continue;
    const s = so + sf.readUInt16BE(r + 10);
    const b = Buffer.from(sf.subarray(s, s + sf.readUInt16BE(r + 8)));
    fam += `${id}=${b.swap16().toString("utf16le")} `;
  }
  const gb = gb2312().filter((c) => set.has(c)).length;
  console.log(
    p.split("/").pop(),
    `file=${raw.length} sfnt=${sf.length} cmap=${set.size} gb2312=${gb}/6763`,
    `weight=${sf.readUInt16BE(t["OS/2"]![0] + 4)} axes=[${axes.join(", ")}]`,
    `names: ${fam}outlines=${t.glyf ? "glyf" : "CFF"}`,
  );
}
