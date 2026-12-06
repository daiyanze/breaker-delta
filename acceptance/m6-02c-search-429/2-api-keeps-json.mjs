// Criterion: "/api/v1 keeps its JSON 429."
// Starts the real local site over fixtures. One client, sending browser
// headers (Accept: text/html, Accept-Language: ja, Sec-Fetch-Site: none),
// reads /api/v1/board until refused: the answer must be 429, JSON, with an
// `error` string and a positive Retry-After. In the same running site the
// same client is then refused on /ja/search, and that answer must be an HTML
// page: the API keeps its JSON while /search no longer answers like the API.
import { fail, floodUntil429, isDelay, startSite } from "./lib.mjs";

const headers = {
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "ja",
  "sec-fetch-site": "none",
  "cf-connecting-ip": "198.51.100.7",
};

const site = await startSite();
let api;
let search;
try {
  api = await floodUntil429(site.url, "/api/v1/board", headers);
  search = await floodUntil429(site.url, "/ja/search?q=wave", headers);
} finally {
  await site.stop();
}

if (api === null) fail("400 reads of /api/v1/board from one client were never refused with 429");
const apiType = api.headers.get("content-type") ?? "";
if (!apiType.includes("application/json")) fail(`the API's 429 is ${apiType}, not JSON`);
let parsed;
try {
  parsed = JSON.parse(api.body);
} catch {
  fail(`the API's 429 body is not JSON: ${api.body.slice(0, 80)}`);
}
if (typeof parsed?.error !== "string" || parsed.error === "") {
  fail(`the API's 429 body has no error string: ${api.body.slice(0, 80)}`);
}
if (!isDelay(api.headers.get("retry-after"))) {
  fail(`the API's 429 has no positive Retry-After (got ${api.headers.get("retry-after")})`);
}
if (search === null) fail("400 searches from the same client were never refused with 429");
const searchType = search.headers.get("content-type") ?? "";
if (!searchType.includes("text/html")) {
  fail(`the API keeps JSON, but /search's 429 is still ${searchType} too, not an HTML page`);
}
console.log(
  `PASS: /api/v1's 429 stays JSON {"error":...} with Retry-After ${api.headers.get("retry-after")} for a browser request, while /search's 429 on the same site is HTML`,
);
