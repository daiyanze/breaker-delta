/**
 * The docs for agents (AgentReady AR-READ-07, AR-READ-09): every page as
 * Markdown at its own address with `.md` (`/api.md`, `/ja/api.md`, the
 * front page at `/index.md`), `llms.txt`, the list of pages with what each
 * is for, and `llms-full.txt`, every English page in one file.
 *
 * The Markdown is written from the parsed pages (`content.gen.ts`), not
 * read from `docs/guide`: the Worker reads no file, and the Traditional
 * Chinese pages exist only as parsed pages. A link to another page is made
 * absolute, to that page's Markdown in the same language, so an agent can
 * follow it without guessing.
 */
import type { Language } from "@bd/contracts";
import type { TextBlock, TextLine, TextPart } from "@bd/ui/patterns";
import { type DocPage, listedPages, pageGroups, pageLabel } from "./content.ts";
import { pathIn } from "./languages.ts";
import { t } from "./strings.ts";

export const LLMS_PATH = "/llms.txt";
export const LLMS_FULL_PATH = "/llms-full.txt";

/** The address of a page's Markdown, without a language. */
export const markdownPath = (path: string) => (path === "/" ? "/index.md" : `${path}.md`);

/** The page path a Markdown address names, or null when it names none. */
export function pagePathOf(markdown: string): string | null {
  if (!markdown.endsWith(".md")) return null;
  const path = markdown.slice(0, -".md".length);
  return path === "/index" ? "/" : path;
}

const markdown = (body: string) =>
  new Response(body, { headers: { "content-type": "text/markdown; charset=utf-8" } });

function part(p: TextPart, lang: Language, origin: string): string {
  if (typeof p === "string") return p;
  if ("href" in p) {
    if (!p.href.startsWith("/")) return `[${p.text}](${p.href})`;
    const [path = "/", hash] = p.href.split("#");
    const to = origin + pathIn(markdownPath(path), lang) + (hash === undefined ? "" : `#${hash}`);
    return `[${p.text}](${to})`;
  }
  if ("code" in p) return `\`${p.text}\``;
  return `**${p.text}**`;
}

const line = (l: TextLine, lang: Language, origin: string) =>
  typeof l === "string" ? l : l.map((p) => part(p, lang, origin)).join("");

const cell = (l: TextLine, lang: Language, origin: string) =>
  line(l, lang, origin).replaceAll("|", "\\|").replaceAll("\n", " ");

function block(b: TextBlock, lang: Language, origin: string): string {
  if (typeof b === "object" && !Array.isArray(b)) {
    if ("list" in b) {
      return b.list
        .map((l, i) => `${b.ordered === true ? `${i + 1}.` : "-"} ${line(l, lang, origin)}`)
        .join("\n");
    }
    if ("code" in b) return `\`\`\`${b.lang ?? ""}\n${b.code.replace(/\n$/, "")}\n\`\`\``;
    if ("note" in b) return b.note.map((l) => `> ${line(l, lang, origin)}`).join("\n>\n");
    if ("table" in b) {
      const row = (cells: readonly TextLine[]) =>
        `| ${cells.map((c) => cell(c, lang, origin)).join(" | ")} |`;
      return [
        row(b.table.head),
        `| ${b.table.head.map(() => "---").join(" | ")} |`,
        ...b.table.rows.map(row),
      ].join("\n");
    }
  }
  return line(b as TextLine, lang, origin);
}

/** One page as Markdown: its title, summary and sections, links in `lang` on `origin`. */
export function pageMarkdown(page: DocPage, lang: Language, origin: string): string {
  const sections = page.sections.map((s) =>
    [`## ${s.heading}`, ...s.body.map((b) => block(b, lang, origin))].join("\n\n"),
  );
  return [
    `# ${page.title.replace(/[.。]$/u, "")}`,
    `> ${page.summary}`,
    `Last updated: ${page.updated}. Page: ${origin}${pathIn(page.path, lang)}`,
    ...sections,
    "",
  ].join("\n\n");
}

export const serveMarkdown = (page: DocPage, lang: Language, origin: string) =>
  markdown(pageMarkdown(page, lang, origin));

/** `llms.txt` (llmstxt.org): the docs' pages by group, each with what it is for. */
export function serveLlms(url: URL, pages: readonly DocPage[]): Response {
  const lang: Language = "en";
  const groups = pageGroups(lang, pages).map((g) =>
    [
      `## ${t(lang, `group.${g.group}`)}`,
      "",
      ...g.pages.map(
        (p) => `- [${pageLabel(p)}](${url.origin}${markdownPath(p.path)}): ${p.summary}`,
      ),
    ].join("\n"),
  );
  const languages = [...new Set(pages.map((p) => p.lang))].filter((l) => l !== lang);
  return markdown(
    [
      `# ${t(lang, "docs.title")}`,
      "",
      "> How to read Breaker Delta, follow it, query its API and MCP server, and run your own: the official docs.",
      "",
      `Every page is also Markdown at its address with \`.md\` (the front page at /index.md). Pages in other languages have the language as a path prefix (${languages.map((l) => pathIn("/", l)).join(", ")}). All English pages in one file: ${url.origin}${LLMS_FULL_PATH}`,
      "",
      ...groups.flatMap((g) => [g, ""]),
    ].join("\n"),
  );
}

/** `llms-full.txt`: every English page, in the list's order, in one Markdown file. */
export function serveLlmsFull(url: URL, pages: readonly DocPage[]): Response {
  return markdown(
    listedPages("en", pages)
      .map((p) => pageMarkdown(p, "en", url.origin))
      .join("\n"),
  );
}
