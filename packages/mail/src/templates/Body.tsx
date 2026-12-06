/** @jsxImportSource react */
/**
 * A hand-written message's body (#156): bold, links and lists, nothing else.
 * The text is parsed here into those three and plain text, and React escapes
 * every character of it, so markup the author types (a heading, a styled
 * block, a table, an image, a script) arrives as the characters typed and
 * takes no effect.
 *
 * - `**words**` is bold;
 * - `[words](https://...)` is a link, to an `https:`, `http:` or `mailto:`
 *   address only (anything else stays text);
 * - a line starting with `- ` or `* ` is an item of a list;
 * - a blank line ends a paragraph; other line breaks are kept.
 */
import type { ReactElement, ReactNode } from "react";
import { BLUE, font, INK, SPACE } from "../style.ts";

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "link"; text: string; href: string };

export type BodyBlock =
  | { kind: "paragraph"; lines: Inline[][] }
  | { kind: "list"; items: Inline[][] };

const INLINE = /\*\*([^*\n]+?)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const SAFE_HREF = /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+)$/i;
const ITEM = /^\s*[-*]\s+(.*)$/;

/** One line's bold words, links and plain text. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  const text = (t: string) => {
    if (t === "") return;
    const last = out.at(-1);
    if (last?.kind === "text") last.text += t;
    else out.push({ kind: "text", text: t });
  };
  for (const m of line.matchAll(INLINE)) {
    text(line.slice(at, m.index));
    if (m[1] !== undefined) out.push({ kind: "bold", text: m[1] });
    else if (m[2] !== undefined && m[3] !== undefined && SAFE_HREF.test(m[3])) {
      out.push({ kind: "link", text: m[2], href: m[3] });
    } else text(m[0]);
    at = (m.index ?? 0) + m[0].length;
  }
  text(line.slice(at));
  return out;
}

/** The message as paragraphs and lists. */
export function parseBody(message: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  for (const raw of message.replace(/\r\n?/g, "\n").split("\n")) {
    const last = blocks.at(-1);
    if (raw.trim() === "") {
      blocks.push({ kind: "paragraph", lines: [] });
      continue;
    }
    const item = ITEM.exec(raw);
    if (item) {
      const content = parseInline(item[1] ?? "");
      if (last?.kind === "list") last.items.push(content);
      else blocks.push({ kind: "list", items: [content] });
      continue;
    }
    const line = parseInline(raw);
    if (last?.kind === "paragraph" && last.lines.length > 0) last.lines.push(line);
    else if (last?.kind === "paragraph") last.lines.push(line);
    else blocks.push({ kind: "paragraph", lines: [line] });
  }
  return blocks.filter((b) => (b.kind === "paragraph" ? b.lines.length > 0 : true));
}

function Line({ parts }: { parts: Inline[] }): ReactElement {
  return (
    <>
      {parts.map((p, i) =>
        p.kind === "bold" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are in a fixed order
          <strong key={i} style={{ fontWeight: 700 }}>
            {p.text}
          </strong>
        ) : p.kind === "link" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are in a fixed order
          <a key={i} href={p.href} style={{ color: BLUE }}>
            {p.text}
          </a>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are in a fixed order
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** The message, drawn in the email's body type. */
export function Body({ message }: { message: string }): ReactElement {
  const blocks = parseBody(message);
  const style = { margin: `0 0 ${SPACE.md}`, ...font("body"), color: INK };
  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === "list") {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: blocks are in a fixed order
            <ul key={i} style={{ ...style, paddingLeft: SPACE.lg }}>
              {b.items.map((item, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: items are in a fixed order
                <li key={j} style={{ margin: `0 0 ${SPACE.xs}` }}>
                  <Line parts={item} />
                </li>
              ))}
            </ul>
          );
        }
        const lines: ReactNode[] = [];
        b.lines.forEach((line, j) => {
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are in a fixed order
          if (j > 0) lines.push(<br key={`br${j}`} />);
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are in a fixed order
          lines.push(<Line key={`l${j}`} parts={line} />);
        });
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks are in a fixed order
          <p key={i} style={style}>
            {lines}
          </p>
        );
      })}
    </>
  );
}
