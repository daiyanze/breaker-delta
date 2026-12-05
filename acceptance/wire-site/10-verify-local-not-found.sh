#!/usr/bin/env bash
# Criterion 8 as the owner amended it on PR #380 (#138 wins): verify-local
# `up` without --fixtures, after the first run: `get /` is 200 with no
# `2.0 scaffold` and prints no page, and `get /topic/nope` is 404 with #138's
# designed not-found page: the site's masthead, the NotFound section with its
# lifebuoy picture, a link to the front page and a link to search; not the
# plain text "not found".
set -uo pipefail
VL="bun scripts/verify-local.ts"
if [ -e .verify/current.json ]; then
  echo "FAIL: a verify-local instance is already running (.verify/current.json); run 'down' first" >&2
  exit 1
fi
had_verify=0; [ -d .verify ] && had_verify=1
run_dir=""
TMP="$(mktemp -d "${TMPDIR:-/tmp}/wire-site-10-XXXXXX")"
cleanup() {
  $VL down >/dev/null 2>&1
  [ -n "$run_dir" ] && rm -rf "$run_dir"
  [ "$had_verify" = 0 ] && rm -rf .verify
  rm -rf "$TMP"
}
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

up="$($VL up 2>&1)" || { echo "$up" | tail -20 >&2; fail "verify-local up"; }
run_dir="$(bun -e 'console.log(JSON.parse(await Bun.file(".verify/current.json").text()).runDir)')"
pipeline="$(bun -e 'console.log(JSON.parse(await Bun.file(".verify/current.json").text()).pipelineUrl)')"

status=""
for _ in $(seq 1 90); do
  status="$(curl -s "$pipeline/health" | bun -e 'const h = JSON.parse(await Bun.stdin.text() || "{}"); console.log(h.lastRun?.status ?? "")' 2>/dev/null)"
  [ -n "$status" ] && [ "$status" != "running" ] && break
  sleep 1
done
[ "$status" = "done" ] || fail "the first run did not finish (status '${status}')"

front="$($VL get / 2>&1)" || fail "verify-local get /: $front"
[[ "$(head -1 <<<"$front")" == 200* ]] || fail "get / answered: $(head -1 <<<"$front")"
ffile="$(sed -n 's/^saved //p' <<<"$front" | head -1)"
[ -f "$ffile" ] || fail "get / saved no file"
[ "$(grep -c '2.0 scaffold' "$ffile")" = 0 ] || fail "get /'s saved file holds '2.0 scaffold'"
if grep -qiE '<html|<body|<main' <<<"$front"; then fail "get / printed the page"; fi

nope="$($VL get /topic/nope 2>&1)" || fail "verify-local get /topic/nope: $nope"
nhead="$(head -1 <<<"$nope")"
[[ "$nhead" == 404* ]] || fail "get /topic/nope answered: $nhead"
[[ "$nhead" == "404 text/html"* ]] || fail "get /topic/nope is not an HTML page: $nhead"
if grep -qiE '<html|<body|<main' <<<"$nope"; then fail "get /topic/nope printed the page"; fi
nfile="$(sed -n 's/^saved //p' <<<"$nope" | head -1)"
[ -f "$nfile" ] || fail "get /topic/nope saved no file"

cat >"$TMP/read.ts" <<'SCRIPT'
// What a reader sees of the saved not-found page, next to the saved front page.
// biome-ignore lint/suspicious/noExplicitAny: HTMLRewriter's handler types are read loosely
type Any = any;
const [frontFile, nopeFile] = process.argv.slice(2) as [string, string];
function fail(why: string): never {
  console.error(`FAIL: get /topic/nope: ${why}`);
  process.exit(1);
}
const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
interface Link {
  href: string;
  text: string;
}
interface Art {
  tag: string;
  name: string;
}
async function read(html: string) {
  const header: Link[] = [];
  const main: Link[] = [];
  const art: Art[] = [];
  let title = "";
  let mains = 0;
  let headings = 0;
  const links = (into: Link[]) => ({
    element(e: Any) {
      into.push({ href: e.getAttribute("href") ?? "", text: "" });
    },
    text(t: Any) {
      const last = into[into.length - 1];
      if (last) last.text += t.text;
    },
  });
  await new HTMLRewriter()
    .on("title", {
      text(t: Any) {
        title += t.text;
      },
    })
    .on("header a[href]", links(header))
    .on("main", {
      element() {
        mains++;
      },
    })
    .on("main h1, main h2", {
      element() {
        headings++;
      },
    })
    .on("main a[href]", links(main))
    .on('main svg[role="img"], main img', {
      element(e: Any) {
        art.push({ tag: e.tagName, name: e.getAttribute("aria-label") ?? e.getAttribute("alt") ?? "" });
      },
    })
    .transform(new Response(html))
    .text();
  for (const l of [...header, ...main]) l.text = decode(l.text);
  return { title: decode(title), header, main, art, mains, headings };
}
const front = await read(await Bun.file(frontFile).text());
const nope = await read(await Bun.file(nopeFile).text());
// The site's name, as the front page's title shows it.
const name = front.title;
if (name === "") fail("the front page has no title to take the site's name from");
if (!nope.header.some((l) => l.href === "/" && l.text === name))
  fail(`no masthead: no link to the front page named "${name}" in the page's header`);
if (nope.mains !== 1) fail(`${nope.mains} content areas, expected one`);
if (nope.headings < 1) fail("the content has no heading");
if (nope.art.length !== 1) fail(`${nope.art.length} pictures in the content, expected the one lifebuoy`);
const picture = nope.art[0] as Art;
if (!/lifebuoy|life buoy|life ring|ring buoy/i.test(picture.name))
  fail(`the content's picture is named "${picture.name}", not a lifebuoy`);
const hrefs = nope.main.map((l) => new URL(l.href, "http://site.test/topic/nope").pathname);
if (hrefs.length !== 2) fail(`${hrefs.length} links in the content, expected two ways out`);
if (!hrefs.includes("/")) fail(`no link to the front page in the content (has ${hrefs.join(", ")})`);
if (!hrefs.includes("/search")) fail(`no link to search in the content (has ${hrefs.join(", ")})`);
console.log(
  `the masthead ("${name}" linking home), one picture named "${picture.name}", links to / and /search`,
);
SCRIPT
seen="$(bun "$TMP/read.ts" "$ffile" "$nfile")" || exit 1
echo "PASS: verify-local up (no --fixtures): after the first run get / is 200, prints no page, and its saved page has 0 '2.0 scaffold'; get /topic/nope is 404 text/html, prints no page, and its saved page is the not-found page: $seen"
