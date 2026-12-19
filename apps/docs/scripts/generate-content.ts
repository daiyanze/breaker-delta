/**
 * Parse the docs' Markdown (`docs/guide/<lang>/*.md`; Traditional Chinese
 * converted from `zh`, see `readGuide`) into
 * `src/core/content.gen.ts` (ADR 0028, section 3):
 *
 *   bun apps/docs/scripts/generate-content.ts          write it
 *   bun apps/docs/scripts/generate-content.ts --check  fail if it is stale
 *
 * A page is front matter, then `##` sections of paragraphs, lists
 * (bulleted or numbered), fenced code blocks (#563; coloured by their
 * language, `sh`, `json` or `ini`, in `highlight.ts`; JSON laid out two
 * spaces deep) and tables (GFM, the
 * first row the headings) and notes: a quote whose first line is
 * `[!NOTE]`, `[!TIP]` or `[!WARNING]` (GitHub's alerts), holding
 * paragraphs only; a warning is set apart from the other two. The front
 * matter's keys: `title`, `summary`,
 * `updated` (YYYY-MM-DD), `group` (one of `GROUPS`, the group it is listed
 * in), `order` (a number, its place in the group), `nav` (its name in the
 * list of pages when that is not its title) and `cards` (the names of the
 * pages the first page offers as ways in: `cards: reading running`). In
 * text: plain text,
 * `**bold**`, `*emphasis*` (written plain), `` `code` `` and links. A link
 * to another page is relative (`install.md`, `install.md#models`) and must
 * name a page that exists in English. Any other Markdown (HTML, images,
 * quotes, `###`) fails the build, by file and line, rather than being
 * dropped: the page component has no place for it yet.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Language, LanguageSchema } from "@bd/contracts";
import type { TextBlock, TextLine, TextPart, TextSection } from "@bd/ui/patterns";
import type { Blockquote, Code, List, Paragraph, PhrasingContent, RootContent, Table } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";
import { toTraditional } from "../../../packages/zh-hant/src/index.ts";
import type { DocPage } from "../src/core/content.ts";
import { GROUPS, type Group } from "../src/core/groups.ts";
import { highlight, isCodeLanguage, LANGUAGES } from "./highlight.ts";

const isGroup = (v: string): v is Group => (GROUPS as readonly string[]).includes(v);

const ROOT = resolve(import.meta.dir, "../../..");
export const GUIDE = join(ROOT, "docs/guide");
export const OUT = join(ROOT, "apps/docs/src/core/content.gen.ts");

class PageError extends Error {}

/** Front matter between `---` lines: `key: value`, one per line. */
export function frontMatter(
  source: string,
  file: string,
): { meta: Map<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(source);
  if (m === null) throw new PageError(`${file}: no front matter`);
  const meta = new Map<string, string>();
  for (const line of (m[1] ?? "").split("\n")) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv === null) throw new PageError(`${file}: front matter line "${line}"`);
    meta.set(kv[1] ?? "", (kv[2] ?? "").trim());
  }
  return { meta, body: source.slice(m[0].length) };
}

const where = (file: string, node: { position?: { start: { line: number } } | undefined }) =>
  `${file}:${node.position?.start.line ?? "?"}`;

/** Plain text of inline nodes, for bold and link text. */
function plain(nodes: readonly PhrasingContent[], file: string): string {
  return nodes
    .map((n) => {
      if (n.type === "text" || n.type === "inlineCode") return n.value;
      if (n.type === "emphasis" || n.type === "strong") return plain(n.children, file);
      if (n.type === "break") return " ";
      throw new PageError(`${where(file, n)}: ${n.type} inside bold or a link`);
    })
    .join("");
}

/** A link's target: another page's path without a language, or an absolute address. */
export function target(url: string, line: string): string {
  if (/^(https?:|mailto:)/.test(url)) return url;
  const m = /^([a-z0-9-]+)\.md(#[a-z0-9-]+)?$/.exec(url);
  if (m === null)
    throw new PageError(`${line}: link "${url}" is neither absolute nor another page (name.md)`);
  const path = m[1] === "index" ? "/" : `/${m[1]}`;
  return path + (m[2] ?? "");
}

function line(p: Pick<Paragraph, "children">, file: string): TextLine {
  const parts: TextPart[] = [];
  const push = (text: string) => {
    const last = parts.at(-1);
    if (typeof last === "string") parts[parts.length - 1] = last + text;
    else parts.push(text);
  };
  for (const n of p.children) {
    if (n.type === "text") push(n.value.replace(/\s*\n\s*/g, " "));
    else if (n.type === "inlineCode") parts.push({ text: n.value, code: true });
    else if (n.type === "emphasis") push(plain(n.children, file));
    else if (n.type === "break") push(" ");
    else if (n.type === "strong") parts.push({ text: plain(n.children, file), strong: true });
    else if (n.type === "link")
      parts.push({ text: plain(n.children, file), href: target(n.url, where(file, n)) });
    else throw new PageError(`${where(file, n)}: ${n.type} is not supported in a docs page`);
  }
  if (parts.length === 0) return "";
  return parts.length === 1 && typeof parts[0] === "string" ? parts[0] : parts;
}

/** A GFM table: its first row the headings, every row as many cells. */
function table(t: Table, file: string): TextBlock {
  const [head, ...rows] = t.children.map((r) => r.children.map((c) => line(c, file)));
  if (head === undefined || rows.length === 0)
    throw new PageError(`${where(file, t)}: a table needs a heading row and a row`);
  return { table: { head, rows } };
}

/** A GitHub alert (`> [!WARNING]` over paragraphs) as a note; a warning keeps its tone. */
function note(q: Blockquote, file: string): TextBlock {
  const [first, ...rest] = q.children;
  const head = first?.type === "paragraph" ? first.children[0] : undefined;
  const m = head?.type === "text" ? /^\[!(NOTE|TIP|WARNING)\]\s*/.exec(head.value) : null;
  if (first?.type !== "paragraph" || head?.type !== "text" || m === null)
    throw new PageError(
      `${where(file, q)}: blockquote is a note only, its first line [!NOTE], [!TIP] or [!WARNING]`,
    );
  const lead = head.value.slice(m[0].length);
  const opening =
    lead === "" ? first.children.slice(1) : [{ ...head, value: lead }, ...first.children.slice(1)];
  const paragraphs: Pick<Paragraph, "children">[] = [];
  if (opening.length > 0) paragraphs.push({ children: opening });
  for (const n of rest) {
    if (n.type !== "paragraph")
      throw new PageError(`${where(file, n)}: a note holds paragraphs only, not ${n.type}`);
    paragraphs.push(n);
  }
  if (paragraphs.length === 0) throw new PageError(`${where(file, q)}: an empty note`);
  return {
    note: paragraphs.map((p) => line(p, file)),
    ...(m[1] === "WARNING" ? { tone: "warning" as const } : {}),
  };
}

function list(l: List, file: string): TextBlock {
  return {
    ...(l.ordered === true ? { ordered: true } : {}),
    list: l.children.map((item) => {
      const [only, ...rest] = item.children;
      if (only?.type !== "paragraph" || rest.length > 0)
        throw new PageError(`${where(file, item)}: a list item is one paragraph`);
      return line(only, file);
    }),
  };
}

/** A section's id: the heading in lowercase ASCII words, or its place on the page. */
export function sectionId(heading: string, index: number): string {
  const id = heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return id === "" ? `s${index + 1}` : id;
}

export function parsePage(lang: Language, name: string, source: string): DocPage {
  const file = `docs/guide/${lang}/${name}.md`;
  const { meta, body } = frontMatter(source, file);
  const need = (key: string) => {
    const v = meta.get(key);
    if (v === undefined || v === "") throw new PageError(`${file}: front matter needs ${key}`);
    return v;
  };
  const updated = need("updated");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(updated)) throw new PageError(`${file}: updated is YYYY-MM-DD`);
  const group = need("group");
  if (!isGroup(group))
    throw new PageError(`${file}: group "${group}" is not one of ${GROUPS.join(", ")}`);
  const order = Number(need("order"));
  if (!Number.isFinite(order)) throw new PageError(`${file}: order is a number`);
  const sections: TextSection[] = [];
  // Blank lines in the front matter's place, so a node's line is the file's.
  const offset = source.length - body.length;
  const lead = "\n".repeat(source.slice(0, offset).split("\n").length - 1);
  const nodes: RootContent[] = fromMarkdown(lead + body, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  }).children;
  for (const n of nodes) {
    if (n.type === "heading" && n.depth === 2) {
      const heading = plain(n.children, file);
      sections.push({ id: sectionId(heading, sections.length), heading, body: [] });
      continue;
    }
    const section = sections.at(-1);
    if (section === undefined)
      throw new PageError(`${where(file, n)}: text before the first ## heading`);
    const blocks = section.body as TextBlock[];
    if (n.type === "paragraph") blocks.push(line(n, file));
    else if (n.type === "list") blocks.push(list(n, file));
    else if (n.type === "code") blocks.push(code(n, file));
    else if (n.type === "table") blocks.push(table(n, file));
    else if (n.type === "blockquote") blocks.push(note(n, file));
    else
      throw new PageError(
        `${where(file, n)}: ${n.type}${"depth" in n ? ` ${n.depth}` : ""} is not supported in a docs page`,
      );
  }
  if (sections.length === 0) throw new PageError(`${file}: no ## section`);
  const ids = sections.map((s) => s.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup !== undefined) throw new PageError(`${file}: two sections have the id ${dup}`);
  const nav = meta.get("nav");
  const cards = (meta.get("cards") ?? "").split(/\s+/).filter((c) => c !== "");
  return {
    lang,
    path: name === "index" ? "/" : `/${name}`,
    title: need("title"),
    summary: need("summary"),
    updated,
    ...(nav === undefined || nav === "" ? {} : { nav }),
    group,
    order,
    ...(cards.length === 0 ? {} : { cards: cards.map((c) => target(`${c}.md`, `${file}: cards`)) }),
    sections,
  };
}

/** A fenced code block, coloured by its language (`highlight.ts`); a fence with none is plain text. */
function code(n: Code, file: string): TextBlock {
  const lang = n.lang ?? "text";
  if (!isCodeLanguage(lang))
    throw new PageError(
      `${where(file, n)}: code in ${lang}; a code block is in ${LANGUAGES.join(", ")} or none`,
    );
  const text = lang === "json" ? prettyJson(n.value, () => where(file, n)) : n.value;
  const parts = highlight(text, lang);
  // The fence's language goes with the block, so the page can mark it (`language-sh`).
  const tagged = n.lang === null || n.lang === undefined ? {} : { lang: n.lang };
  return parts === undefined ? { code: text, ...tagged } : { code: text, parts, ...tagged };
}

/**
 * A JSON block laid out the one way, two spaces deep, whatever the Markdown
 * wrote: one line is hard to read and scrolls off a phone. JSON that does
 * not parse fails the build, so a reader never copies a broken example.
 */
function prettyJson(text: string, at: () => string): string {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new PageError(`${at()}: a json code block that is not JSON`);
  }
  return JSON.stringify(value, null, 2);
}

/** The lines of a block that may hold links: none in a code block; a table's cells; a note's paragraphs. */
function lines(b: TextBlock): readonly TextLine[] {
  if (typeof b === "object" && !Array.isArray(b)) {
    if ("list" in b) return b.list;
    if ("code" in b) return [];
    if ("note" in b) return b.note;
    if ("table" in b) return [...b.table.head, ...b.table.rows.flat()];
  }
  return [b as TextLine];
}

/** The Markdown files of one language's folder, by name; none when there is no folder. */
function markdownIn(dir: string, lang: string): string[] {
  try {
    return readdirSync(join(dir, lang))
      .filter((f) => f.endsWith(".md"))
      .sort();
  } catch {
    return [];
  }
}

/**
 * Every page under `dir`, checked: English has every page; each link names
 * one. Traditional Chinese has no folder of its own: each Simplified page is
 * converted with `@bd/zh-hant` (ADR 0032), its `/zh-hans/` addresses made
 * `/zh-hant/`, unless `zh-Hant/<name>.md` is there to take its place.
 */
export function readGuide(dir: string = GUIDE): DocPage[] {
  const pages: DocPage[] = [];
  for (const lang of LanguageSchema.options) {
    const own = new Set(markdownIn(dir, lang));
    const names =
      lang === "zh-Hant" ? [...new Set([...own, ...markdownIn(dir, "zh")])].sort() : [...own];
    for (const f of names) {
      const name = f.slice(0, -".md".length);
      if (!/^[a-z0-9-]+$/.test(name))
        throw new PageError(`docs/guide/${lang}/${f}: a page's name is a-z, 0-9 and -`);
      const source = own.has(f)
        ? readFileSync(join(dir, lang, f), "utf8")
        : // An address on a site in Simplified is the same one in Traditional.
          toTraditional(readFileSync(join(dir, "zh", f), "utf8")).replaceAll(
            "/zh-hans/",
            "/zh-hant/",
          );
      pages.push(parsePage(lang, name, source));
    }
  }
  const english = new Set(pages.filter((p) => p.lang === "en").map((p) => p.path));
  if (!english.has("/")) throw new PageError("docs/guide/en/index.md is missing");
  for (const p of pages) {
    if (!english.has(p.path))
      throw new PageError(`docs/guide/${p.lang}${p.path}: no English page at this path`);
    for (const c of p.cards ?? [])
      if (!english.has(c))
        throw new PageError(`docs/guide/${p.lang}${p.path}: card for ${c}, which is no page`);
    for (const s of p.sections)
      for (const b of s.body)
        for (const l of lines(b))
          for (const part of typeof l === "string" ? [] : l)
            if (typeof part === "object" && "href" in part && part.href.startsWith("/")) {
              const path = part.href.replace(/#.*$/, "");
              if (!english.has(path))
                throw new PageError(
                  `docs/guide/${p.lang}${p.path}: link to ${part.href}, which is no page`,
                );
            }
  }
  return pages;
}

const BIOME = join(ROOT, "node_modules/.bin/biome");

/** The file's text, formatted as `bun run format` would leave it. */
export function render(pages: readonly DocPage[]): string {
  const text = [
    "// Generated by apps/docs/scripts/generate-content.ts from docs/guide. Do not edit:",
    "// edit the Markdown and run `bun apps/docs/scripts/generate-content.ts`.",
    'import type { DocPage } from "./content.ts";',
    "",
    `export const PAGES: readonly DocPage[] = ${JSON.stringify(pages, null, 2)};`,
    "",
  ].join("\n");
  const run = Bun.spawnSync([BIOME, "format", `--stdin-file-path=${OUT}`], {
    stdin: new TextEncoder().encode(text),
  });
  if (run.exitCode !== 0) throw new Error(`biome format failed: ${run.stderr.toString()}`);
  return run.stdout.toString();
}

if (import.meta.main) {
  const text = render(readGuide());
  if (process.argv.includes("--check")) {
    if (readFileSync(OUT, "utf8") !== text) {
      console.error(
        "apps/docs/src/core/content.gen.ts is stale: run bun apps/docs/scripts/generate-content.ts",
      );
      process.exit(1);
    }
  } else {
    writeFileSync(OUT, text);
    console.log(`[docs] wrote ${OUT}`);
  }
}
