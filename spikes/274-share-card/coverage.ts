// Which GB 2312 characters the one-file Noto subset lacks, and what the numbered slices hold.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { gb2312 } from "./gb2312.ts";

const ranges = (u: string) =>
  new Set(
    u.split(",").flatMap((r) => {
      const [a, b] = r
        .trim()
        .replace("U+", "")
        .split("-")
        .map((x) => Number.parseInt(x, 16));
      return Array.from({ length: (b ?? a!) - a! + 1 }, (_, i) => a! + i);
    }),
  );
for (const [pkg, w] of [
  ["noto-serif-sc", 900],
  ["noto-sans-sc", 400],
] as const) {
  const dir = `node_modules/@fontsource/${pkg}`;
  const uni = JSON.parse(readFileSync(`${dir}/unicode.json`, "utf8")) as Record<string, string>;
  const slices = Object.entries(uni).filter(([k]) => /^\[\d+\]$/.test(k));
  const all = new Set(slices.flatMap(([, u]) => [...ranges(u)]));
  const gb = gb2312();
  console.log(pkg, "keys", Object.keys(uni).length, "numbered slices", slices.length);
  console.log("  gb2312 in slices:", gb.filter((c) => all.has(c)).length, "codepoints:", all.size);
  const files = readdirSync(`${dir}/files`).filter((f) =>
    new RegExp(`^${pkg}-\\d+-${w}-normal\\.woff2$`).test(f),
  );
  const bytes = files.reduce((s, f) => s + statSync(`${dir}/files/${f}`).size, 0);
  console.log("  slice files:", files.length, "woff2 bytes:", bytes);
}
