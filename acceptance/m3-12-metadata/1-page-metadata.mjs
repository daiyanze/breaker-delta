// Criterion: "Metadata for each page type is tested."
// Summary: "Titles, descriptions, share tags, structured data."
//
// Starts the real local site (busy fixtures, with the pipeline's real share
// cards) and reads the <head> a search engine or a link preview reads, for
// one page of every page type the site routes (front page, edition, topic,
// track record, search, sources, one source group, echoes, changes), in
// every language the site has. Each page must have:
// - titles: a non-empty <title>, different from every other page type's in
//   that language; the topic page's names its headline, the source page's
//   its group's name;
// - descriptions: a non-empty <meta name="description">; the topic and the
//   source page each have their own, not the front page's; the front page's
//   differs from language to language;
// - share tags: og:title, og:description, og:image, og:site_name (the site's
//   name), og:type ("article" on the topic page, "website" on the front
//   page), og:url (the page's own absolute URL in that language) and
//   twitter:card; the topic page's og:title names its headline;
// - structured data: at least one <script type="application/ld+json"> that
//   parses as JSON-LD with a schema.org @context and a @type; the front page
//   has a WebSite whose name is the site's name, the topic page an Article
//   (or a kind of Article) whose headline is the topic's headline in that
//   language.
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

const headOf = (html) => {
  const end = html.indexOf("</head>");
  return end === -1 ? html : html.slice(0, end);
};

/** The content of the first <meta> whose property or name is `key`, or null. */
function meta(head, key) {
  for (const m of head.matchAll(/<meta\b[^>]*>/g)) {
    const tag = m[0];
    const name = /\b(?:property|name)="([^"]*)"/.exec(tag)?.[1];
    if (name !== key) continue;
    const content = /\bcontent="([^"]*)"/.exec(tag)?.[1];
    return content === undefined ? null : decode(content).trim();
  }
  return null;
}

function title(head) {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(head);
  return m ? decode(m[1]).trim() : null;
}

/** Every JSON-LD node on the page (arrays and @graph flattened), or an error. */
function jsonLd(html) {
  const nodes = [];
  const contexts = [];
  const scripts = [
    ...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ];
  if (scripts.length === 0) return { error: "no application/ld+json script" };
  for (const s of scripts) {
    let data;
    try {
      data = JSON.parse(s[1]);
    } catch (e) {
      return { error: `ld+json does not parse: ${e.message}` };
    }
    const walk = (v, context) => {
      if (Array.isArray(v)) {
        for (const x of v) walk(x, context);
        return;
      }
      if (v === null || typeof v !== "object") return;
      const ctx = v["@context"] ?? context;
      if (v["@context"] !== undefined) contexts.push(v["@context"]);
      if (v["@type"] !== undefined) nodes.push({ ...v, "@context": ctx });
      if (v["@graph"] !== undefined) walk(v["@graph"], ctx);
    };
    walk(data, undefined);
  }
  return { nodes, contexts };
}

const isSchemaOrg = (c) =>
  typeof c === "string"
    ? /^https?:\/\/schema\.org\/?$/.test(c)
    : Array.isArray(c)
      ? c.some(isSchemaOrg)
      : c !== null && typeof c === "object" && Object.values(c).some(isSchemaOrg);

const types = (n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]]).map(String);
const text = (v) => (typeof v === "string" ? v : Array.isArray(v) ? v.map(text).join(" ") : "");

const site = await startSite();
const failures = [];
let checked = 0;
try {
  if (site.slug === "")
    failures.push("the busy fixture set has no topic with a card in every language");
  if (site.slot === "") failures.push("the busy fixture set has no edition");
  if (site.group === null) failures.push("the busy fixture set has no source group with a page");
  const word = (site.headlines[site.defaultLanguage] ?? "").split(" ")[0] || "chip";
  const pages = {
    front: "/",
    edition: `/edition/${site.slot}`,
    topic: `/topic/${site.slug}`,
    record: "/record",
    search: `/search?q=${encodeURIComponent(word)}`,
    sources: "/sources",
    source: `/sources/${site.group?.id ?? ""}`,
    echoes: "/echoes",
    changes: "/changes",
  };
  const frontDescriptions = new Map();
  for (const lang of site.languages) {
    const prefix = lang === site.defaultLanguage ? "" : `/${lang}`;
    const titles = new Map();
    const descriptions = {};
    for (const [type, path] of Object.entries(pages)) {
      const href = prefix + (path === "/" && prefix !== "" ? "/" : path);
      const where = `${type} ${href}`;
      const res = await fetch(site.url + href);
      const html = await res.text();
      if (res.status !== 200) {
        failures.push(`${where}: answered ${res.status}`);
        continue;
      }
      checked += 1;
      const head = headOf(html);
      const fail = (m) => failures.push(`${where}: ${m}`);

      // Titles
      const t = title(head);
      if (!t) fail("no <title>");
      else {
        const other = titles.get(t);
        if (other) fail(`<title> "${t}" is the same as the ${other} page's`);
        titles.set(t, type);
      }
      if (type === "topic" && t && !t.includes(site.headlines[lang])) {
        fail(`<title> "${t}" does not name the headline "${site.headlines[lang]}"`);
      }
      if (type === "source" && t && !t.includes(site.group.name)) {
        fail(`<title> "${t}" does not name the group "${site.group.name}"`);
      }

      // Descriptions
      const d = meta(head, "description");
      if (!d) fail('no <meta name="description">');
      descriptions[type] = d;

      // Share tags
      const ogTitle = meta(head, "og:title");
      if (!ogTitle) fail("no og:title");
      if (type === "topic" && ogTitle && !ogTitle.includes(site.headlines[lang])) {
        fail(`og:title "${ogTitle}" does not name the headline`);
      }
      if (!meta(head, "og:description")) fail("no og:description");
      if (!meta(head, "og:image")) fail("no og:image");
      if (!meta(head, "twitter:card")) fail("no twitter:card");
      const siteName = meta(head, "og:site_name");
      if (siteName !== site.siteName) fail(`og:site_name is ${siteName}, not "${site.siteName}"`);
      const ogType = meta(head, "og:type");
      if (!ogType) fail("no og:type");
      else if (type === "topic" && ogType !== "article")
        fail(`og:type is "${ogType}", not "article"`);
      else if (type === "front" && ogType !== "website")
        fail(`og:type is "${ogType}", not "website"`);
      const ogUrl = meta(head, "og:url");
      const own = new URL(href, site.url);
      const wanted = [own.href, own.origin + own.pathname];
      if (ogUrl === null) fail("no og:url");
      else if (!wanted.includes(ogUrl)) fail(`og:url is ${ogUrl}, not ${own.href}`);

      // Structured data
      const ld = jsonLd(html);
      if (ld.error) fail(ld.error);
      else {
        if (ld.nodes.length === 0) fail("ld+json has no node with a @type");
        if (!ld.contexts.some(isSchemaOrg)) fail("ld+json has no schema.org @context");
        if (type === "front") {
          const ws = ld.nodes.find((n) => types(n).includes("WebSite"));
          if (!ws) fail("ld+json has no WebSite");
          else if (text(ws.name) !== site.siteName) fail(`WebSite name is "${text(ws.name)}"`);
        }
        if (type === "topic") {
          const articles = ld.nodes.filter((n) =>
            types(n).some((x) => /Article$|^BlogPosting$/.test(x)),
          );
          if (articles.length === 0) fail("ld+json has no Article");
          else if (!articles.some((a) => text(a.headline) === site.headlines[lang])) {
            fail(`no Article's headline is "${site.headlines[lang]}"`);
          }
        }
      }
    }
    for (const type of ["topic", "source"]) {
      if (descriptions[type] && descriptions[type] === descriptions.front) {
        failures.push(`${type} (${lang}): description is the front page's, not its own`);
      }
    }
    if (descriptions.front) {
      const same = frontDescriptions.get(descriptions.front);
      if (same) failures.push(`front: description in ${lang} is the same as in ${same}`);
      frontDescriptions.set(descriptions.front, lang);
    }
  }
} finally {
  await site.stop();
}

if (failures.length > 0) {
  const shown = failures.slice(0, 12).join(" | ");
  console.error(
    `FAIL (${failures.length} problems): ${shown}${failures.length > 12 ? " | ..." : ""}`,
  );
  process.exit(1);
}
console.log(
  `PASS: ${checked} pages (9 page types x ${site.languages.join(", ")}) each serve their own title, a description, share tags (og:title, og:description, og:image, og:url, og:type, og:site_name, twitter:card) and schema.org JSON-LD; the front page a WebSite, the topic page an Article with its headline`,
);
