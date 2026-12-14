/**
 * Smoke test for a deployed landing page (#492): the `preview` workflow runs
 * it on every PR's `bd-landing` preview, after the preview is up.
 *
 *   bun apps/landing/scripts/preview-smoke.ts <landing URL>
 *
 * Plain HTTP, no browser. It passes when:
 * - `/`, `/zh-hans/` and `/ja/` answer 200 in their language, and every file of
 *   the landing page's own they link to (`/client`, `/fonts`, `/icons`: the
 *   Worker's assets) answers 200;
 * - an unknown path answers 404;
 * - one of the site's old paths answers 301, and a POST to one 308, to the
 *   same path and query on the live beat (ADR 0026, section 10).
 *
 * A preview binds nothing (`previews` in wrangler.jsonc), so it shows no
 * live figures and its form cannot save; neither is checked here.
 */
import { BEATS, liveBeats } from "../src/core/beats.ts";

/** The landing page's own files: the ones the Worker serves as assets. */
const OWN_FILE = /(?:href|src)="(\/(?:client|fonts|icons)\/[^"]+)"/g;

/** What failed on the landing page at `base`, one line each; empty when it passes. */
export async function smoke(base: string): Promise<string[]> {
  const origin = new URL(base).origin;
  const failures: string[] = [];
  const get = (path: string, init?: RequestInit) =>
    fetch(origin + path, { redirect: "manual", ...init });

  const files = new Set<string>();
  for (const [path, lang] of [
    ["/", "en"],
    ["/zh-hans/", "zh-Hans"],
    ["/ja/", "ja"],
  ] as const) {
    const res = await get(path);
    const html = await res.text();
    if (res.status !== 200) failures.push(`${path}: ${res.status}, not 200`);
    else if (!html.includes(`<html lang="${lang}"`)) failures.push(`${path}: not in ${lang}`);
    for (const m of html.matchAll(OWN_FILE)) if (m[1] !== undefined) files.add(m[1]);
  }
  if (files.size === 0) failures.push("the pages link to none of their own files");
  for (const file of files) {
    const res = await get(file);
    await res.arrayBuffer();
    if (res.status !== 200) failures.push(`${file}: ${res.status}, not 200`);
  }

  const missing = await get("/nowhere-smoke");
  await missing.arrayBuffer();
  if (missing.status !== 404) failures.push(`/nowhere-smoke: ${missing.status}, not 404`);

  const [beat] = liveBeats(BEATS);
  if (beat === undefined) failures.push("no live beat to redirect to");
  else {
    for (const [method, path, status] of [
      ["GET", "/topic/smoke?x=1", 301],
      ["POST", "/unsubscribe?token=smoke", 308],
    ] as const) {
      const res = await get(path, { method });
      await res.arrayBuffer();
      const location = res.headers.get("location");
      if (res.status !== status || location !== beat.origin + path) {
        failures.push(
          `${method} ${path}: ${res.status} to ${location}, not ${status} to ${beat.origin + path}`,
        );
      }
    }
  }
  return failures;
}

if (import.meta.main) {
  const base = process.argv[2];
  if (base === undefined || !/^https?:\/\//.test(base)) {
    console.error("usage: bun apps/landing/scripts/preview-smoke.ts <landing URL>");
    process.exit(2);
  }
  const failures = await smoke(base);
  for (const line of failures) console.error(`FAIL ${line}`);
  if (failures.length > 0) process.exit(1);
  console.log(`landing smoke: ${new URL(base).origin} passes`);
}
