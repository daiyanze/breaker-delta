// Criterion: "A topic page's share preview shows the right image and title."
// Starts the real local site (busy fixtures) with the pipeline's real share
// cards over an empty temporary data directory. For a topic page in every
// language the site has, the head a link preview reads must name:
// - og:title: the topic's headline in that language (alone, or followed by
//   " · <site name>"), the same headline the card draws;
// - og:image: that topic's own landscape card in that language, at an
//   absolute URL on the site.
// Fetching og:image must answer a 1200x630 PNG, and the same bytes must then
// be stored under og/ in the pipeline's storage (drawn on first request, then
// stored). The cards are saved in $ONUS_PICTURES for a person to judge.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startSite } from "./site.mjs";

const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** The content of the first <meta> whose property or name is `key`, or null. */
function meta(html, key) {
  for (const m of html.matchAll(/<meta\b[^>]*>/g)) {
    const tag = m[0];
    const name = /\b(?:property|name)="([^"]*)"/.exec(tag)?.[1];
    if (name !== key) continue;
    const content = /\bcontent="([^"]*)"/.exec(tag)?.[1];
    return content === undefined ? null : decode(content);
  }
  return null;
}

function pngSize(bytes) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath ?? e.path, e.name));
}

const site = await startSite();
const failures = [];
const proved = [];
try {
  if (site.slug === "") failures.push("the busy fixture set has no topic with a share card");
  const pictures = process.env.ONUS_PICTURES;
  for (const [lang, card] of Object.entries(site.cards)) {
    const prefix = lang === site.defaultLanguage ? "" : `/${lang}`;
    const page = `${prefix}/topic/${site.slug}`;
    const res = await fetch(site.url + page);
    const html = await res.text();
    if (res.status !== 200) {
      failures.push(`GET ${page} answered ${res.status}`);
      continue;
    }
    const headline = card?.headline?.text;
    const title = meta(html, "og:title");
    const titles = [headline, `${headline} · ${site.siteName}`];
    if (title === null) failures.push(`${page}: no og:title`);
    else if (!titles.includes(title)) {
      failures.push(`${page}: og:title is "${title}", not the topic's headline "${headline}"`);
    }
    const image = meta(html, "og:image");
    const want = `${site.url}/og/topic/${site.slug}/${lang}-landscape.png`;
    if (image !== want) {
      failures.push(`${page}: og:image is ${image}, not ${want}`);
      continue;
    }
    const before = filesUnder(join(site.dataDir, "blobs")).length;
    const img = await fetch(image);
    const bytes = new Uint8Array(await img.arrayBuffer());
    const size = pngSize(bytes);
    if (img.status !== 200 || size === null) {
      failures.push(`${image} answered ${img.status} ${img.headers.get("content-type")}, no PNG`);
      continue;
    }
    if (size.width !== 1200 || size.height !== 630) {
      failures.push(`${image} is ${size.width}x${size.height}, not 1200x630`);
    }
    const stored = filesUnder(join(site.dataDir, "blobs")).filter(
      (f) => f.includes(`${join("blobs", "og")}`) && Buffer.from(readFileSync(f)).equals(bytes),
    );
    if (stored.length === 0) {
      failures.push(`${image}: the card was not stored under og/ (${before} files before)`);
    }
    if (pictures) {
      mkdirSync(pictures, { recursive: true });
      writeFileSync(join(pictures, `m3-14-topic-card-${lang}-landscape.png`), bytes);
    }
    if (title !== null && titles.includes(title)) proved.push(lang);
  }
} finally {
  await site.stop();
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.join(" | ")}`);
  process.exit(1);
}
console.log(
  `PASS: topic page ${site.slug} in ${proved.join(", ")} names its headline as og:title and its own 1200x630 landscape card as og:image, drawn on first request and stored under og/`,
);
