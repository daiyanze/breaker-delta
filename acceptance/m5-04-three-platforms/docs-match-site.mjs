// Criterion: "... by following the docs" - what the docs tell a user the
// site shows is what the site shows after a run.
//
// The check starts local mode from this checkout as the docs say
// (`bun run local`, here on fixture sources with the fake model, a fresh
// data folder and free ports), waits for the first run to finish, and reads
// the front page the way a user sees it. Then it reads README.md and
// docs/local-mode.md for what they say the site shows:
//   - a sentence saying the site shows a placeholder page, or quoting a text
//     the site shows ("..."), must match the page: the quoted text is on it,
//     and a placeholder is only claimed when the page is one;
//   - a sentence saying the site does not read the pipeline's database must
//     match too: the page shows a topic the run stored in the database.
// A sentence that negates the claim ("no longer", "not ... placeholder") is
// left alone.
import { Database } from "bun:sqlite";
import { spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { read, root } from "./workflow.mjs";

const DOCS = ["README.md", "docs/local-mode.md"];

function fail(message) {
  throw new Error(message);
}

function freePort() {
  return new Promise((ok, no) => {
    const s = createServer();
    s.once("error", no);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

function pageText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Prose sentences of a Markdown text, code blocks left out, with their line numbers. */
function sentences(text) {
  const out = [];
  let fence = false;
  let para = [];
  let start = 0;
  const flush = () => {
    if (para.length) {
      const whole = para.join(" ");
      // Stops inside `code` are not sentence ends: hide them while splitting.
      const joined = whole.replace(/`[^`]*`/g, (m) => m.replace(/[.;!?]/g, "․"));
      for (const s of joined.split(/(?<=[.;!?])\s+(?=[A-Z*"(])|;\s+/))
        out.push({ line: start + 1, text: s.replace(/․/g, "."), para: whole });
    }
    para = [];
  };
  text.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      flush();
      fence = !fence;
      return;
    }
    if (fence) return;
    if (line.trim() === "" || /^\s*(#|\||- |\* |\d+\. )/.test(line)) flush();
    if (line.trim() === "") return;
    if (para.length === 0) start = i;
    para.push(line.trim());
  });
  flush();
  return out;
}

const NEGATED = /\b(no longer|not|never|instead of|isn't|is not|doesn't show|does not show|nor)\b/i;

async function main() {
  const dataDir = realpathSync(mkdtempSync(join(tmpdir(), "bd-m5-04-site-")));
  const port = await freePort();
  const webPort = await freePort();
  const proc = spawn(process.execPath, ["run", "local"], {
    cwd: root,
    detached: true,
    stdio: "ignore",
    env: {
      ...process.env,
      BD_DATA_DIR: dataDir,
      BD_PORT: String(port),
      BD_WEB_PORT: String(webPort),
      BD_TICK_SECONDS: "3600",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
      READ_SOURCE: "",
      FIXTURE_SET: "",
    },
  });
  let exited = false;
  proc.on("exit", () => {
    exited = true;
  });
  try {
    let run = null;
    for (let i = 0; i < 180 && !run; i++) {
      try {
        const h = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
        if (h?.lastRun?.status === "done") run = h.lastRun;
        else if (h?.lastRun?.status === "failed")
          fail(`setup: the first run failed: ${JSON.stringify(h.lastRun)}`);
      } catch (err) {
        if (String(err.message).startsWith("setup:")) throw err;
      }
      if (!run) await Bun.sleep(1000);
    }
    if (!run) fail("setup: `bun run local` did not finish a run within 180s");
    const res = await fetch(`http://127.0.0.1:${webPort}/`);
    if (res.status !== 200) fail(`setup: the site answered ${res.status} on /`);
    const page = pageText(await res.text());

    const db = new Database(join(dataDir, "content.db"), { readonly: true });
    const names = [
      ...db.query("SELECT name AS t FROM topics").all(),
      ...db.query("SELECT title AS t FROM summary_texts").all(),
    ]
      .map((r) => String(r.t).trim())
      .filter((t) => t.length >= 4)
      .sort((a, b) => b.length - a.length);
    db.close();
    const shown = names.find((t) => page.includes(t));
    const placeholder = /\bscaffold\b|\bplaceholder\b|arrives in milestone/i.test(page);

    const wrong = [];
    for (const file of DOCS) {
      const text = read(join(root, file));
      if (text === null) continue;
      for (const s of sentences(text)) {
        if (!/\bsite\b/i.test(s.text)) continue;
        const where = `${file}:${s.line}`;
        if (/\b(does not|doesn't|cannot|can't)\s+read\b[^.]*\bdatabase\b/i.test(s.text) && shown)
          wrong.push(
            `${where} says the site does not read the database, but it shows the run's topic "${shown}": "${s.text}"`,
          );
        if (NEGATED.test(s.text)) continue;
        if (/\bplaceholder\b/i.test(s.text) && !placeholder)
          wrong.push(
            `${where} says the site shows a placeholder, but after a run it shows the front page: "${s.text}"`,
          );
      }
      // A quoted text the docs say the site shows: `the site shows "..."`, or `shows a page ("...")`.
      const paras = new Map(sentences(text).map((s) => [s.line, s.para]));
      for (const [line, para] of paras) {
        for (const m of para.matchAll(/\bsite\s+shows?\b([^".]{0,60}?)\(?"([^"]{4,})"/gi)) {
          if (NEGATED.test(m[1])) continue;
          const quote = m[2].replace(/[.,]$/, "");
          if (!page.includes(quote))
            wrong.push(
              `${file}:${line} quotes the site as showing "${quote}", which the page does not show`,
            );
        }
      }
    }
    if (!shown)
      fail("setup: the front page shows no topic the run stored; cannot compare the docs with it");
    if (wrong.length) fail(`the docs do not say what the site shows:\n${wrong.join("\n")}`);
    console.log(
      `PASS: after the first run of \`bun run local\` (slot ${run.slot}) the site's front page shows the stored topic "${shown}", and nothing in ${DOCS.join(" or ")} says it shows a placeholder or a text it does not show, or that it does not read the database`,
    );
  } finally {
    try {
      process.kill(-proc.pid, "SIGINT");
    } catch {}
    for (let i = 0; i < 100 && !exited; i++) await Bun.sleep(100);
    try {
      process.kill(-proc.pid, "SIGKILL");
    } catch {}
    rmSync(dataDir, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (err) {
  console.error(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
