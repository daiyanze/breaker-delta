/** @jsxImportSource preact */
/**
 * A long text page (#150, boards 41 to 43: privacy, terms): the page
 * header (`PageHero`: a large title and a one-sentence summary beside it),
 * a line with the date the text was last updated, then one `Band` per
 * section, the small heading in the rail and the text beside it, stacked on
 * phones. The text is paragraphs and lists, each line at most
 * `--text-page-measure` long; a part of a line may be a link or bold. The
 * page passes finished text; nothing here runs a script. Styles:
 * `TextPage.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";
import { PageHero } from "../PageHero/PageHero.tsx";

/** A part of a line: plain text, a link, or bold text (the lead of a list item). */
export type TextPart = string | { text: string; href: string } | { text: string; strong: true };

/** One paragraph or list item: plain text, or parts in order. */
export type TextLine = string | readonly TextPart[];

/** A paragraph, or a list of items. */
export type TextBlock = TextLine | { list: readonly TextLine[] };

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
  return <strong key={i}>{p.text}</strong>;
}

function line(l: TextLine): VNode | string | (VNode | string)[] {
  return typeof l === "string" ? l : l.map(part);
}

const isList = (b: TextBlock): b is { list: readonly TextLine[] } =>
  typeof b === "object" && !Array.isArray(b) && "list" in b;

function block(b: TextBlock, i: number): VNode {
  if (isList(b))
    return (
      <ul key={i} class="TextPage-list">
        {b.list.map((item, j) => (
          <li key={j}>{line(item)}</li>
        ))}
      </ul>
    );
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
            <div class="TextPage-body">{s.body.map(block)}</div>
          </Band>
        ))}
      </div>
    </div>
  );
}
