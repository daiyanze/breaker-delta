// Criterion: "Exceeding the rate returns a rate-limit response."
// Starts the real local site and reads a topic's JSON under /api/v1 from one
// client. The first read must succeed (200); reading on, up to 3000 times,
// must be answered with HTTP 429 at some point.
import { startSite } from "./site.mjs";

const MAX = 3000;
const BATCH = 25;
const site = await startSite();
let first = null;
let limitedAt = null;
let limited = null;
const others = new Map();
try {
  const path = `/api/v1/topics/${site.slug}`;
  const firstRes = await fetch(site.url + path);
  first = firstRes.status;
  await firstRes.arrayBuffer();
  if (first === 200) {
    let sent = 1;
    while (sent < MAX && limitedAt === null) {
      const batch = await Promise.all(
        Array.from({ length: BATCH }, async () => {
          const res = await fetch(site.url + path);
          const body = await res.text();
          return { status: res.status, headers: res.headers, body };
        }),
      );
      for (const r of batch) {
        sent += 1;
        if (r.status === 429 && limitedAt === null) {
          limitedAt = sent;
          limited = r;
        } else if (r.status !== 200) {
          others.set(r.status, (others.get(r.status) ?? 0) + 1);
        }
      }
    }
  }
} finally {
  await site.stop();
}

if (first !== 200) {
  console.error(`FAIL: the first read of /api/v1/topics/<slug> answered ${first}, not 200`);
  process.exit(1);
}
if (limitedAt === null) {
  const extra = [...others].map(([s, n]) => `${n}x ${s}`).join(", ");
  console.error(
    `FAIL: ${MAX} reads from one client and no 429${extra ? ` (other: ${extra})` : ""}`,
  );
  process.exit(1);
}
const retry = limited.headers.get("retry-after");
console.log(
  `PASS: reads past the rate are answered 429 (first at read ${limitedAt}${retry ? `, retry-after ${retry}` : ""}) after a first read of 200`,
);
