// Helper (not a check), loaded by the checks of this folder under Bun.
//
// Starts local mode as a user does (`bun apps/local/start.ts`) with a fresh
// temporary BD_DATA_DIR, free ports, BD_SETUP=skip, BD_SOURCES=fixtures,
// MODEL_DRIVER=fake and READ_SOURCE=fixtures (no network, no secret), fetches
// the privacy page in each language over HTTP, and returns the text of its
// "What we keep" section: the <section> labelled by `band-keep`, or the one
// whose heading is the page's "What we keep" heading (en.ts, zh.ts, ja.ts,
// key `privacy.keep.heading`). Its list items are returned one by one too.
// It stops local mode and removes the data folder in every case.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const ROOT = process.cwd();

export const LANGS = [
  { lang: "en", path: "/privacy" },
  { lang: "zh", path: "/zh/privacy" },
  { lang: "ja", path: "/ja/privacy" },
] as const;
export type Lang = (typeof LANGS)[number]["lang"];

export class CheckFailure extends Error {}
export function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  throw new CheckFailure(message);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function freePort(): number {
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("") });
  const port = s.port;
  s.stop(true);
  return port;
}

async function headings(): Promise<Record<Lang, string | undefined>> {
  const key = "privacy.keep.heading";
  const read = async (lang: Lang): Promise<string | undefined> => {
    try {
      const mod = await import(`${ROOT}/apps/web/src/core/strings/${lang}.ts`);
      return (mod[lang] as Record<string, string> | undefined)?.[key];
    } catch {
      return undefined;
    }
  };
  return { en: await read("en"), zh: await read("zh"), ja: await read("ja") };
}

export interface KeepSection {
  lang: Lang;
  path: string;
  heading: string;
  text: string;
  items: string[];
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

interface Section {
  labelledBy: string;
  heading: string;
  text: string;
  items: string[];
}

async function sections(html: string): Promise<Section[]> {
  const out: Section[] = [];
  const open: Section[] = [];
  let inHeading = false;
  let item: string[] | null = null;
  await new HTMLRewriter()
    .on("section", {
      element(el) {
        const s: Section = {
          labelledBy: el.getAttribute("aria-labelledby") ?? "",
          heading: "",
          text: "",
          items: [],
        };
        out.push(s);
        open.push(s);
        el.onEndTag(() => {
          open.pop();
        });
      },
    })
    .on("section h2", {
      element(el) {
        inHeading = true;
        el.onEndTag(() => {
          inHeading = false;
        });
      },
    })
    .on("section li", {
      element(el) {
        const parts: string[] = [];
        item = parts;
        el.onEndTag(() => {
          const s = open[open.length - 1];
          if (s) s.items.push(squash(parts.join("")));
          item = null;
        });
      },
    })
    .on("*", {
      text(t) {
        const s = open[open.length - 1];
        if (s === undefined) return;
        s.text += t.text;
        if (inHeading) s.heading += t.text;
        if (item !== null) item.push(t.text);
      },
    })
    .transform(new Response(html))
    .text();
  return out.map((s) => ({ ...s, heading: squash(s.heading), text: squash(s.text) }));
}

/** Runs local mode, reads each language's "What we keep" section, then stops. */
export async function keepSections(): Promise<KeepSection[]> {
  const dataDir = mkdtempSync(join(tmpdir(), "bd-privacy-"));
  const webPort = freePort();
  const pipePort = freePort();
  const output: string[] = [];
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.BD_BRIDGE_COMMAND;
  const proc = Bun.spawn(["bun", "apps/local/start.ts"], {
    cwd: ROOT,
    env: {
      ...env,
      BD_DATA_DIR: dataDir,
      BD_PORT: String(pipePort),
      BD_WEB_PORT: String(webPort),
      BD_TICK_SECONDS: "86400",
      BD_SETUP: "skip",
      BD_SOURCES: "fixtures",
      MODEL_DRIVER: "fake",
      READ_SOURCE: "fixtures",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const drain = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) output.push(decoder.decode(chunk));
  };
  void drain(proc.stdout);
  void drain(proc.stderr);
  const site = `http://127.0.0.1:${webPort}`;
  const stop = async () => {
    proc.kill("SIGTERM");
    const exited = await Promise.race([
      proc.exited.then(() => true),
      sleep(15000).then(() => false),
    ]);
    if (!exited) {
      proc.kill("SIGKILL");
      await proc.exited;
    }
    rmSync(dataDir, { recursive: true, force: true });
  };

  try {
    const deadline = Date.now() + 90_000;
    for (;;) {
      if (proc.exitCode !== null) {
        fail(
          `local mode exited (${proc.exitCode}): ${output.join("").trim().split("\n").slice(-5).join(" | ")}`,
        );
      }
      try {
        const res = await fetch(`${site}/`);
        await res.arrayBuffer();
        if (res.status === 200) break;
      } catch {}
      if (Date.now() > deadline) fail("local mode's site did not answer within 90 s");
      await sleep(300);
    }

    const names = await headings();
    const found: KeepSection[] = [];
    for (const { lang, path } of LANGS) {
      const res = await fetch(new URL(path, site));
      const html = await res.text();
      if (res.status !== 200) fail(`${path} answered ${res.status}`);
      const lang_ = /<html[^>]*\blang="([^"]+)"/.exec(html)?.[1] ?? "";
      if (!lang_.toLowerCase().startsWith(lang)) {
        fail(`${path} is not a ${lang} page (html lang="${lang_}")`);
      }
      const all = await sections(html);
      const keep =
        all.find((s) => s.labelledBy === "band-keep") ??
        all.find((s) => names[lang] !== undefined && s.heading === squash(names[lang] as string));
      if (keep === undefined) fail(`${path} has no "What we keep" section`);
      found.push({ lang, path, heading: keep.heading, text: keep.text, items: keep.items });
    }
    return found;
  } finally {
    await stop();
  }
}

/** Runs a check body, prints its line and exits 0, or prints FAIL and exits 1. */
export async function check(body: () => Promise<string>): Promise<void> {
  try {
    console.log(await body());
    process.exit(0);
  } catch (err) {
    if (!(err instanceof CheckFailure)) {
      console.error(`FAIL: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`);
    }
    process.exit(1);
  }
}
