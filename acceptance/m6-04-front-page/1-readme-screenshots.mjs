// Summary item: README screenshots.
//
// The README must show at least one picture of the site: an image (markdown
// or <img>) whose file is in the repository and would be published by git
// (not ignored), that decodes as PNG, JPEG, GIF or WebP, is at least 640 px
// wide and 300 px high (a page, not an icon), and has alt text for a visitor
// who cannot see it. Whether the picture shows the running site is judged by
// sight: each one is copied into $ONUS_PICTURES. Leaves nothing else behind.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { fail, published, ROOT, readme, resolveTarget, targets } from "./readme.mjs";

/** Width and height of a PNG, JPEG, GIF or WebP, or null. */
function size(buf) {
  if (
    buf.length > 24 &&
    buf.readUInt32BE(0) === 0x89504e47 &&
    buf.toString("latin1", 12, 16) === "IHDR"
  )
    return { kind: "PNG", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 10 && buf.toString("latin1", 0, 3) === "GIF")
    return { kind: "GIF", w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
  if (
    buf.length > 30 &&
    buf.toString("latin1", 0, 4) === "RIFF" &&
    buf.toString("latin1", 8, 12) === "WEBP"
  ) {
    const chunk = buf.toString("latin1", 12, 16);
    if (chunk === "VP8X")
      return { kind: "WebP", w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { kind: "WebP", w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 ")
      return { kind: "WebP", w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { kind: "JPEG", w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

const images = targets(readme()).filter((t) => t.image);
if (images.length === 0) fail("the README shows no picture at all");

const good = [];
const problems = [];
for (const { alt, target } of images) {
  const file = resolveTarget("README.md", target);
  if (file === null) {
    problems.push(`${target}: not a file in the repository (a remote image can change or vanish)`);
    continue;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    problems.push(`${target}: no such file`);
    continue;
  }
  if (!published(file)) {
    problems.push(`${target}: git ignores it, so the front page would not show it`);
    continue;
  }
  const dims = size(readFileSync(file));
  if (!dims) {
    problems.push(`${target}: not a PNG, JPEG, GIF or WebP`);
    continue;
  }
  if (dims.w < 640 || dims.h < 300) {
    problems.push(`${target}: ${dims.w}x${dims.h}, too small to be a screenshot of the site`);
    continue;
  }
  if (!alt) {
    problems.push(`${target}: no alt text`);
    continue;
  }
  good.push({ file, target, alt, ...dims });
}
if (good.length === 0) fail(`the README shows no screenshot of the site: ${problems.join("; ")}`);

const dir = process.env.ONUS_PICTURES;
if (dir) {
  mkdirSync(dir, { recursive: true });
  for (const [i, g] of good.entries()) {
    copyFileSync(g.file, join(dir, `readme-${i + 1}-${basename(g.file)}`));
  }
}
console.log(
  `PASS: the README shows ${good.length} screenshot(s) from the repository (${good
    .map((g) => `${g.target.replace(ROOT, "")} ${g.kind} ${g.w}x${g.h}`)
    .join(", ")})${dir ? `, copied to ${dir} to judge by sight` : ""}`,
);
