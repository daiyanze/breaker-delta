/**
 * Helper for the checks (not a check), run with Bun. Starts the real local
 * site and the real local pipeline over a fresh temporary data folder, wired
 * as `apps/local/start.ts` wires them: the site reads the pipeline's content
 * database (read-only) and keeps its page cache; the pipeline gets the site
 * as its `SiteCache`. The pipeline runs one full run (the start-up tick)
 * with fixture sources and the fake model, so nothing is fetched.
 *
 * Then it picks a published summary that registered a wave's prediction,
 * requests that topic's pages over HTTP so the site caches them (the topic
 * page, its API answer, the front page), and withdraws the summary with the
 * desk's withdraw action, in process, as the site calls it locally:
 *
 *   withdraw   the first own function of `pipeline.desk` whose name matches
 *              /withdraw/i, called (editor, { summaryId, topicId, texts })
 *              with editor { id: "this-machine", method: "local" } and
 *              texts [{ lang: "en", text: <a note to readers> }].
 *
 * Right after the action (well inside one minute, so a page cached before it
 * is still fresh unless something dropped it) the same pages are requested
 * again. Prints one JSON line with what each page showed before and after,
 * the purges the site received, and the prediction as stored and as the API
 * shows it before and after. `error` is set when a step could not be done;
 * `missing` when the desk has no withdraw action. Deletes the data folder.
 */
import { Database as SQLite } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPipeline } from "../../apps/pipeline/src/local/index.ts";
import { startSite } from "../../apps/web/src/local/index.ts";

const EDITOR = { id: "this-machine", method: "local" } as const;
const NOTE = "Withdrawn by the desk: the claim could not be confirmed.";

class Missing extends Error {}

const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** Whether `text` (or its HTML-escaped form, or a common apostrophe escape) is in `body`. */
const shows = (body: string, text: string) =>
  body.includes(text) ||
  body.includes(escapeHtml(text)) ||
  body.includes(escapeHtml(text).replaceAll("&#39;", "&#x27;")) ||
  body.includes(JSON.stringify(text).slice(1, -1));

const dataDir = mkdtempSync(join(tmpdir(), "bd-m4-05-"));
const file = join(dataDir, "content.db");
const purges: { topicIds: string[]; purged: number | null; at: number }[] = [];
let out: Record<string, unknown> = {};

const site = startSite({
  port: 0,
  vars: { MODEL_DRIVER: "fake" },
  dataDir,
  log: () => {},
});
const recordingSite = {
  async purge(request: { slot: string; topicIds: string[] }) {
    const record = {
      topicIds: [...request.topicIds],
      purged: null as number | null,
      at: Date.now(),
    };
    purges.push(record);
    const result = await site.purge(request);
    record.purged = result.purged;
    return result;
  },
};

let pipeline: ReturnType<typeof startPipeline> | null = null;
try {
  pipeline = startPipeline({
    dataDir,
    port: 0,
    tickSeconds: 3600,
    vars: { MODEL_DRIVER: "fake" },
    sources: "fixtures",
    site: recordingSite,
    secret: () => undefined,
    log: () => {},
  });
  await pipeline.idle();

  const read = <T>(q: string, ...p: (string | number)[]): T[] => {
    const db = new SQLite(file, { readonly: true });
    try {
      return db.query(q).all(...p) as T[];
    } finally {
      db.close();
    }
  };
  const run = read<{ status: string }>("SELECT status FROM runs ORDER BY rowid DESC LIMIT 1")[0];
  if (run?.status !== "done")
    throw new Error(`setup: the first run ended ${run?.status ?? "missing"}, not done`);

  type Pick = {
    summaryId: string;
    topicId: string;
    slug: string;
    title: string;
    body: string;
    predictionId: string;
    criterion: string;
    hash: string;
  };
  const candidates = read<Pick>(
    `SELECT s.id AS summaryId, t.id AS topicId, t.slug, x.title, x.body,
       p.id AS predictionId, p.criterion, p.hash
     FROM predictions p
     JOIN summaries s ON s.id = p.summary_id AND s.status = 'published'
     JOIN topics t ON t.id = p.topic_id AND t.merged_into IS NULL
     JOIN summary_texts x ON x.summary_id = s.id AND x.lang = 'en'
     WHERE NOT EXISTS (SELECT 1 FROM summaries later WHERE later.topic_id = s.topic_id
                         AND later.status = 'published' AND later.rowid > s.rowid)
     ORDER BY t.id`,
  );
  const lang = "en";
  const pages = (slug: string) => [`/${lang}/topic/${slug}`, `/${lang}/`];
  const get = async (path: string) => {
    const res = await fetch(site.url + path, { headers: { "accept-language": "en" } });
    return { status: res.status, body: await res.text() };
  };
  const api = async (slug: string) => {
    const r = await get(`/api/v1/topics/${slug}`);
    let json: Record<string, unknown> | null = null;
    try {
      json = JSON.parse(r.body);
    } catch {}
    return { ...r, json };
  };

  // The first candidate whose summary text the topic page shows before the withdrawal.
  let chosen: Pick | null = null;
  let before: Record<
    string,
    { status: number; title: boolean; body: boolean; criterion?: boolean }
  > = {};
  let apiBefore: Awaited<ReturnType<typeof api>> | null = null;
  const fragmentOf = (body: string) =>
    (body.split(/\n+/).find((l) => l.trim().length >= 20) ?? body)
      .trim()
      .replace(/^[#>*\-\s]+/, "")
      .slice(0, 200);
  for (const c of candidates) {
    const seen: typeof before = {};
    for (const path of pages(c.slug)) {
      const r = await get(path);
      seen[path] = {
        status: r.status,
        title: shows(r.body, c.title),
        body: shows(r.body, fragmentOf(c.body)),
        criterion: shows(r.body, c.criterion),
      };
    }
    const a = await api(c.slug);
    seen.api = {
      status: a.status,
      title: shows(a.body, c.title),
      body: shows(a.body, fragmentOf(c.body)),
    };
    if (seen[pages(c.slug)[0]]?.body) {
      chosen = c;
      before = seen;
      apiBefore = a;
      break;
    }
  }
  if (!chosen) {
    throw new Error(
      `setup: no topic page shows its published summary's text before the withdrawal (${candidates.length} wave(s) with a prediction and a published summary)`,
    );
  }
  // Request each page a second time, so each is surely in the site's cache.
  for (const path of pages(chosen.slug)) await get(path);
  await api(chosen.slug);

  const desk = pipeline.desk as unknown as Record<string, unknown>;
  const name = Object.keys(desk).find((k) => typeof desk[k] === "function" && /withdraw/i.test(k));
  if (!name) {
    throw new Missing(
      `the desk has no withdraw action (no function on the desk actions matches /withdraw/i; it has ${Object.keys(desk).join(", ")})`,
    );
  }
  const purgesBefore = purges.length;
  const actedAt = Date.now();
  const result = await (desk[name] as (...a: unknown[]) => Promise<unknown>).call(desk, EDITOR, {
    summaryId: chosen.summaryId,
    topicId: chosen.topicId,
    texts: [{ lang, text: NOTE }],
  });

  const fragment = fragmentOf(chosen.body);
  const after: typeof before = {};
  for (const path of pages(chosen.slug)) {
    const r = await get(path);
    after[path] = {
      status: r.status,
      title: shows(r.body, chosen.title),
      body: shows(r.body, fragment),
      criterion: shows(r.body, chosen.criterion),
    };
  }
  const apiAfter = await api(chosen.slug);
  after.api = {
    status: apiAfter.status,
    title: shows(apiAfter.body, chosen.title),
    body: shows(apiAfter.body, fragment),
  };
  const checkedAt = Date.now();

  const topicOf = (a: Awaited<ReturnType<typeof api>> | null) =>
    a?.json && a.json.kind === "topic" ? (a.json.topic as Record<string, unknown>) : null;
  const predictionOf = (a: Awaited<ReturnType<typeof api>> | null) => {
    const p = topicOf(a)?.prediction as Record<string, unknown> | null | undefined;
    if (!p) return null;
    return {
      id: p.id,
      hash: p.hash,
      criterion: (p.criterion as { text?: string } | undefined)?.text ?? null,
    };
  };
  const storedAfter = read<{ id: string; hash: string; criterion: string; summaryId: string }>(
    "SELECT id, hash, criterion, summary_id AS summaryId FROM predictions WHERE topic_id = ?",
    chosen.topicId,
  );
  const withdrawals = read<{ id: string; kind: string }>(
    "SELECT id, kind FROM corrections WHERE summary_id = ?",
    chosen.summaryId,
  );

  out = {
    action: name,
    result,
    summary: {
      id: chosen.summaryId,
      topicId: chosen.topicId,
      slug: chosen.slug,
      title: chosen.title,
      fragment,
    },
    before,
    after,
    summaryStatusAfter:
      (topicOf(apiAfter)?.summary as { status?: string } | undefined)?.status ?? null,
    elapsedMs: checkedAt - actedAt,
    purges: purges.slice(purgesBefore),
    withdrawals,
    prediction: {
      stored: { id: chosen.predictionId, hash: chosen.hash, criterion: chosen.criterion },
      storedAfter,
      apiBefore: predictionOf(apiBefore),
      apiAfter: predictionOf(apiAfter),
      apiAfterStatus: apiAfter.status,
    },
  };
} catch (err) {
  out = {
    error: err instanceof Error ? err.message : String(err),
    missing: err instanceof Missing,
  };
} finally {
  await pipeline?.stop();
  await site.stop();
  rmSync(dataDir, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify(out)}\n`);
process.exit(0);
