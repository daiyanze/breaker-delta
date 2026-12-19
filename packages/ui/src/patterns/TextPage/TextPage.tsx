/** @jsxImportSource preact */
/**
 * A long text page (#150, boards 41 to 43: privacy, terms): the page
 * header (`PageHero`: a large title and a one-sentence summary beside it),
 * a line with the date the text was last updated, then one `Band` per
 * section, the small heading in the rail and the text beside it, stacked on
 * phones. The text is paragraphs, lists (bulleted or numbered) and code
 * blocks, each line at most `--text-page-measure` long; a part of a line
 * may be a link, bold or code (#563: the docs site's commands). The page
 * passes finished text; nothing here runs a script. Styles:
 * `TextPage.css`.
 */
import type { VNode } from "preact";
import CopyLink from "../../primitives/CopyLink/CopyLink.island.tsx";
import { Band } from "../Band/Band.tsx";
import { PageHero } from "../PageHero/PageHero.tsx";

/** A part of a line: plain text, a link, bold text (the lead of a list item), or code. */
export type TextPart =
  | string
  | { text: string; href: string }
  | { text: string; strong: true }
  | { text: string; code: true };

/** One paragraph or list item: plain text, or parts in order. */
export type TextLine = string | readonly TextPart[];

/** A table: a row of column headings, then rows of cells, as many cells as headings. */
export interface TextTable {
  head: readonly TextLine[];
  rows: readonly (readonly TextLine[])[];
}

/**
 * What a part of a code block is, for its colour: a command or a section
 * (`keyword`), a quoted string, a number or `true` (`literal`), a flag, a
 * variable or a key (`name`), or a comment.
 */
export type CodeKind = "keyword" | "string" | "literal" | "name" | "comment";

/** A part of a code block: plain text, or text of one kind. */
export type CodePart = string | { text: string; kind: CodeKind };

/**
 * A paragraph, a list of items (numbered when `ordered`), a code block
 * (lines kept as written, in the browser's code face; with `parts`, the
 * same text cut into coloured parts, worked out before the page is made),
 * a table (the docs
 * site's comparisons), or a note set apart from the text: paragraphs, a
 * `warning` one for what can go wrong.
 */
export type TextBlock =
  | TextLine
  | { list: readonly TextLine[]; ordered?: boolean }
  | { code: string; parts?: readonly CodePart[]; lang?: string }
  | { table: TextTable }
  | { note: readonly TextLine[]; tone?: "warning" };

/** The words on a code block's copy button, in the page's language. */
export interface CopyWords {
  label: string;
  copied: string;
  failed: string;
}

export interface TextSection {
  /** Unique on the page; the heading's id is `band-<id>` (`Band`). */
  id: string;
  /** The small heading in the rail. */
  heading: string;
  /** The section's text, in order. */
  body: readonly TextBlock[];
}

export interface TextPageProps {
  /** The page's one `h1`: "Privacy." */
  title: string;
  /** One sentence beside the title. */
  summary: string;
  /**
   * When the text last changed: the words before the date ("Last updated"),
   * the date as an ISO day for `<time datetime>`, and the date as written
   * in the page's language.
   */
  updated: { label: string; date: string; text: string };
  sections: readonly TextSection[];
}

function part(p: TextPart, i: number): VNode | string {
  if (typeof p === "string") return p;
  if ("href" in p)
    return (
      <a key={i} href={p.href}>
        {p.text}
      </a>
    );
  if ("code" in p)
    return (
      <code key={i} class="TextPage-code">
        {p.text}
      </code>
    );
  return <strong key={i}>{p.text}</strong>;
}

function line(l: TextLine): VNode | string | (VNode | string)[] {
  return typeof l === "string" ? l : l.map(part);
}

const isList = (b: TextBlock): b is { list: readonly TextLine[]; ordered?: boolean } =>
  typeof b === "object" && !Array.isArray(b) && "list" in b;

const isCode = (b: TextBlock): b is { code: string; parts?: readonly CodePart[]; lang?: string } =>
  typeof b === "object" && !Array.isArray(b) && "code" in b;

const isTable = (b: TextBlock): b is { table: TextTable } =>
  typeof b === "object" && !Array.isArray(b) && "table" in b;

const isNote = (b: TextBlock): b is { note: readonly TextLine[]; tone?: "warning" } =>
  typeof b === "object" && !Array.isArray(b) && "note" in b;

/**
 * One block of text as `TextPage` draws it: a paragraph, a list or a code
 * block. `DocsPage` draws its sections' text with it, so the two pages set
 * text the same way.
 */
export function textBlock(b: TextBlock, i: number, copy?: CopyWords): VNode {
  if (isNote(b))
    return (
      <aside
        key={i}
        class="TextPage-note"
        {...(b.tone === undefined ? {} : { "data-tone": b.tone })}
      >
        {b.note.map((l, j) => (
          <p key={j} class="TextPage-text">
            {line(l)}
          </p>
        ))}
      </aside>
    );
  if (isList(b)) {
    const items = b.list.map((item, j) => <li key={j}>{line(item)}</li>);
    return b.ordered === true ? (
      <ol key={i} class="TextPage-list">
        {items}
      </ol>
    ) : (
      <ul key={i} class="TextPage-list">
        {items}
      </ul>
    );
  }
  // A table scrolls sideways on a narrow screen rather than squeeze its
  // columns, so its frame takes focus to be scrolled from the keyboard. The
  // first cell of each row names the row.
  if (isTable(b))
    return (
      <div key={i} class="TextPage-tableFrame" tabindex={0}>
        <table class="TextPage-table">
          <thead>
            <tr>
              {b.table.head.map((h, j) => (
                <th key={j} scope="col">
                  {line(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.table.rows.map((r, j) => (
              <tr key={j}>
                {r.map((c, k) =>
                  k === 0 ? (
                    <th key={k} scope="row">
                      {line(c)}
                    </th>
                  ) : (
                    <td key={k}>{line(c)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  // A code block scrolls sideways rather than wrap a command, so it takes
  // focus to be scrolled from the keyboard.
  if (isCode(b)) {
    const pre = (
      <pre key={i} class="TextPage-pre" tabindex={0}>
        {/* The fence's language, as Markdown renderers mark it, for a reader that lifts the code (AgentReady AR-READ-05). */}
        <code class={b.lang === undefined ? undefined : `language-${b.lang}`}>
          {b.parts === undefined
            ? b.code
            : b.parts.map((p, j) =>
                typeof p === "string" ? (
                  p
                ) : (
                  <span key={j} class={`TextPage-${p.kind}`}>
                    {p.text}
                  </span>
                ),
              )}
        </code>
      </pre>
    );
    // With the words for it, a button over the block copies its text.
    return copy === undefined ? (
      pre
    ) : (
      <div key={i} class="TextPage-codeBlock">
        <div class="TextPage-codeBar">
          <CopyLink text={b.code} {...copy} />
        </div>
        {pre}
      </div>
    );
  }
  return (
    <p key={i} class="TextPage-text">
      {line(b)}
    </p>
  );
}

export function TextPage(props: TextPageProps): VNode {
  const { updated } = props;
  return (
    <div class="TextPage">
      <PageHero title={props.title} text={props.summary} />
      <p class="TextPage-updated">
        {updated.label} <time datetime={updated.date}>{updated.text}</time>
      </p>
      <div class="TextPage-sections">
        {props.sections.map((s) => (
          <Band key={s.id} id={s.id} name={s.heading}>
            <div class="TextPage-body">{s.body.map((b, i) => textBlock(b, i))}</div>
          </Band>
        ))}
      </div>
    </div>
  );
}
