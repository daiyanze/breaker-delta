// Criterion: "The feed validates." (Summary: an Atom feed of wave-formed events.)
//
// Starts the real local site over the `busy` fixtures, finds the Atom feed
// the way a feed reader does (the front page's
// <link rel="alternate" type="application/atom+xml">, else a usual path),
// downloads it over HTTP, and holds it to what the W3C feed validator checks
// for Atom (RFC 4287): well-formed XML, the Atom namespace, the required and
// at-most-once elements of the feed, of each entry and of each person, valid
// RFC 3339 dates, absolute and unique ids, text-construct types, alternate
// links unique per type and language, an alternate link where there is no
// content, a self link naming the feed's own address, and a served type the
// validator accepts. It then checks the entries are the wave-formed events:
// one per wave_formed change in the fixtures (up to the feed limit), each
// linking to its topic's page, which the site serves wherever the fixtures
// hold that topic.

import { fail, splitLanguage, withSite } from "./site.mjs";
import { attr, kids, parseXml } from "./xml.mjs";

const ATOM = "http://www.w3.org/2005/Atom";
const XHTML = "http://www.w3.org/1999/xhtml";
const RFC3339 =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
const CANDIDATES = [
  "/feed.xml",
  "/atom.xml",
  "/feed",
  "/feed.atom",
  "/index.atom",
  "/changes.atom",
  "/changes/feed.xml",
];
const FEED_LIMIT = 100;

const result = await withSite("busy", async ({ url, queries, get }) => {
  const meta = await queries.siteMeta();

  // 1. Find the feed.
  const front = await get("/");
  if (front.status !== 200) fail(`the front page answered ${front.status}`);
  const html = await front.text();
  let feedPath = null;
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (
      /type\s*=\s*["']application\/atom\+xml["']/i.test(tag) &&
      /rel\s*=\s*["']alternate["']/i.test(tag)
    ) {
      const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
      if (href) {
        feedPath = new URL(href.replaceAll("&amp;", "&"), url).pathname;
        break;
      }
    }
  }
  const discovered = feedPath !== null;
  if (!discovered) {
    for (const p of CANDIDATES) {
      const r = await get(p);
      if (r.status === 200 && /<feed\b/.test(await r.text())) {
        feedPath = p;
        break;
      }
    }
  }
  if (feedPath === null) {
    fail(`no Atom feed: the front page links none and ${CANDIDATES.join(", ")} serve none`);
  }

  // 2. Served as a feed.
  const res = await get(feedPath);
  if (res.status !== 200) fail(`${feedPath} answered ${res.status}`);
  const type = (res.headers.get("content-type") ?? "").toLowerCase();
  if (!/^(application\/atom\+xml|application\/xml|text\/xml)\b/.test(type)) {
    fail(`${feedPath} is served as "${type}", not application/atom+xml`);
  }
  const body = await res.text();

  // 3. Well-formed XML in the Atom namespace.
  let feed;
  try {
    feed = parseXml(body);
  } catch (err) {
    fail(`${feedPath} is not well-formed XML: ${err.message}`);
  }
  if (feed.ns !== ATOM || feed.local !== "feed") {
    fail(`the root is {${feed.ns}}${feed.local}, not an Atom <feed>`);
  }

  const one = (node, local, where) => {
    const found = kids(node, ATOM, local);
    if (found.length !== 1) fail(`${where} has ${found.length} <${local}>, needs exactly one`);
    return found[0];
  };
  const atMostOne = (node, local, where) => {
    const found = kids(node, ATOM, local);
    if (found.length > 1) fail(`${where} has ${found.length} <${local}>, allows one at most`);
    return found[0];
  };
  const absoluteIri = (value, where) => {
    const v = value.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\S+$/.test(v)) fail(`${where} "${v}" is not an absolute IRI`);
    return v;
  };
  const date = (node, where) => {
    const v = node.text.trim();
    if (!RFC3339.test(v) || Number.isNaN(Date.parse(v)))
      fail(`${where} "${v}" is not an RFC 3339 date`);
    return Date.parse(v);
  };
  const textConstruct = (node, where) => {
    const t = attr(node, "type") ?? "text";
    if (!["text", "html", "xhtml"].includes(t)) fail(`${where} has type="${t}"`);
    if (t === "xhtml") {
      const divs = node.children.filter((c) => c.ns === XHTML && c.local === "div");
      if (divs.length !== 1 || node.children.length !== 1)
        fail(`${where} (xhtml) needs one xhtml <div>`);
    } else if (node.children.length > 0) {
      fail(`${where} (type ${t}) holds child elements`);
    }
    if (t !== "xhtml" && node.text.trim() === "") fail(`${where} is empty`);
  };
  const person = (node, where) => {
    one(node, "name", where);
    if (kids(node, ATOM, "name")[0].text.trim() === "") fail(`${where} has an empty <name>`);
    atMostOne(node, "uri", where);
    atMostOne(node, "email", where);
  };
  const links = (node, where) => {
    const alternates = new Set();
    for (const link of kids(node, ATOM, "link")) {
      const href = attr(link, "href");
      if (href === undefined || href.trim() === "") fail(`a <link> in ${where} has no href`);
      const rel = attr(link, "rel") ?? "alternate";
      if (rel === "alternate") {
        const key = `${attr(link, "type") ?? ""}|${attr(link, "hreflang") ?? ""}`;
        if (alternates.has(key))
          fail(`${where} has two alternate links with the same type and hreflang`);
        alternates.add(key);
      }
    }
  };

  // 4. The feed's own elements.
  absoluteIri(one(feed, "id", "the feed").text, "the feed's id");
  textConstruct(one(feed, "title", "the feed"), "the feed's title");
  const feedUpdated = date(one(feed, "updated", "the feed"), "the feed's updated");
  for (const local of ["subtitle", "rights"]) {
    const n = atMostOne(feed, local, "the feed");
    if (n) textConstruct(n, `the feed's ${local}`);
  }
  for (const local of ["generator", "icon", "logo"]) atMostOne(feed, local, "the feed");
  links(feed, "the feed");
  const self = kids(feed, ATOM, "link").find((l) => attr(l, "rel") === "self");
  if (!self) fail('the feed has no <link rel="self">');
  const selfUrl = new URL(attr(self, "href"), url);
  if (selfUrl.pathname !== feedPath)
    fail(`the self link names ${selfUrl.pathname}, the feed is at ${feedPath}`);
  const feedAuthors = kids(feed, ATOM, "author");
  for (const [n, a] of feedAuthors.entries()) person(a, `the feed's author ${n + 1}`);

  // 5. Each entry.
  const entries = kids(feed, ATOM, "entry");
  if (entries.length === 0)
    fail("the feed has no entry, while the fixtures hold wave-formed events");
  const ids = new Set();
  const topicSlugs = [];
  for (const [n, entry] of entries.entries()) {
    const where = `entry ${n + 1}`;
    const id = absoluteIri(one(entry, "id", where).text, `${where}'s id`);
    if (ids.has(id)) fail(`${where} repeats the id ${id}`);
    ids.add(id);
    textConstruct(one(entry, "title", where), `${where}'s title`);
    const updated = date(one(entry, "updated", where), `${where}'s updated`);
    if (updated > feedUpdated) fail(`${where} is updated after the feed's own updated`);
    const published = atMostOne(entry, "published", where);
    if (published) date(published, `${where}'s published`);
    const summary = atMostOne(entry, "summary", where);
    if (summary) textConstruct(summary, `${where}'s summary`);
    const rights = atMostOne(entry, "rights", where);
    if (rights) textConstruct(rights, `${where}'s rights`);
    atMostOne(entry, "source", where);
    const content = atMostOne(entry, "content", where);
    if (content) {
      const t = attr(content, "type") ?? "text";
      if (attr(content, "src") !== undefined && !summary)
        fail(`${where} has out-of-line content and no summary`);
      if (["text", "html", "xhtml"].includes(t)) textConstruct(content, `${where}'s content`);
      else if (!/^[\w.+-]+\/[\w.+-]+$/.test(t)) fail(`${where}'s content has type="${t}"`);
    }
    links(entry, where);
    const alternate = kids(entry, ATOM, "link").find(
      (l) => (attr(l, "rel") ?? "alternate") === "alternate",
    );
    if (!content && !alternate) fail(`${where} has neither content nor an alternate link`);
    const authors = kids(entry, ATOM, "author");
    for (const [k, a] of authors.entries()) person(a, `${where}'s author ${k + 1}`);
    if (feedAuthors.length === 0 && authors.length === 0) {
      fail(`${where} has no author and the feed has none either`);
    }
    // The entry's page: a topic page on this site, which the site serves.
    if (!alternate) fail(`${where} links to no page`);
    const page = new URL(attr(alternate, "href"), url);
    if (page.origin !== new URL(url).origin) fail(`${where} links off the site: ${page.href}`);
    const { path } = splitLanguage(page.pathname, meta);
    const slug = /^\/topic\/([^/]+)$/.exec(path)?.[1];
    if (!slug) fail(`${where} links to ${page.pathname}, not a topic page`);
    // The fixtures hold a page for some topics only; where they hold one,
    // the site must serve it at the entry's link.
    if ((await queries.topic(decodeURIComponent(slug))) !== null) {
      const served = await get(page.pathname + page.search);
      if (served.status !== 200) fail(`${where}'s page ${page.pathname} answered ${served.status}`);
    }
    topicSlugs.push(decodeURIComponent(slug));
  }

  // 6. The entries are the wave-formed events.
  const formed = [];
  let before;
  do {
    const page = await queries.changes(
      before === undefined ? { types: ["wave_formed"] } : { types: ["wave_formed"], before },
    );
    for (const run of page.runs)
      for (const c of run.changes) if (c.type === "wave_formed") formed.push(c.topic.slug);
    before = page.nextBefore ?? undefined;
  } while (before !== undefined && formed.length < FEED_LIMIT);
  const expected = Math.min(formed.length, FEED_LIMIT);
  if (entries.length !== expected) {
    fail(
      `the feed has ${entries.length} entries; the fixtures hold ${formed.length} wave-formed events (expected ${expected})`,
    );
  }
  const formedSet = new Set(formed);
  const stray = topicSlugs.filter((s) => !formedSet.has(s));
  if (stray.length > 0) fail(`entries for topics with no wave-formed event: ${stray.join(", ")}`);
  const wanted = formed.slice(0, expected);
  const missing = [...new Set(wanted)].filter((s) => !topicSlugs.includes(s));
  if (missing.length > 0) fail(`wave-formed events missing from the feed: ${missing.join(", ")}`);

  return { feedPath, discovered, count: entries.length };
});

console.log(
  `PASS: ${result.feedPath} (${result.discovered ? "linked from the front page" : "found at a usual path"}) is a valid Atom feed of the ${result.count} wave-formed events, each entry linking to its topic page`,
);
process.exit(0);
