/**
 * Syntax highlighting for the docs' code blocks, done when the content is
 * generated, so the page carries finished parts and runs no script. A
 * block's language is its fence's info string: `sh`, `json`, `ini` or
 * `text` (plain; also a fence with none). The tokenizers are small and
 * line-based on purpose: they colour what a reader scans for (the command,
 * its flags, strings, comments, keys) and leave the rest plain, and joining
 * the parts gives back the code exactly.
 */
import type { CodeKind, CodePart } from "@bd/ui/patterns";

export const LANGUAGES = ["sh", "json", "ini", "text"] as const;
export type CodeLanguage = (typeof LANGUAGES)[number];
export const isCodeLanguage = (v: string): v is CodeLanguage =>
  (LANGUAGES as readonly string[]).includes(v);

/** Parts in order; neighbours of one kind (or both plain) are merged. */
class Parts {
  readonly list: CodePart[] = [];
  add(text: string, kind?: CodeKind): void {
    if (text === "") return;
    const last = this.list.at(-1);
    if (kind === undefined && typeof last === "string")
      this.list[this.list.length - 1] = last + text;
    else if (kind !== undefined && typeof last === "object" && last.kind === kind)
      this.list[this.list.length - 1] = { text: last.text + text, kind };
    else this.list.push(kind === undefined ? text : { text, kind });
  }
}

/**
 * A shell session: the command word of each command (at the start of a
 * line, after `|`, `&&`, `||`, `;` or `(`) is a keyword; `-f` and `--flag`,
 * `$NAME`, `${...}` and the name in `NAME=value` are names; quoted strings
 * are strings; `#` to the end of the line is a comment. A line ending in
 * `\` goes on, so the next line starts no command.
 */
function sh(code: string, out: Parts): void {
  let goesOn = false;
  for (const [n, line] of code.split("\n").entries()) {
    if (n > 0) out.add("\n");
    let atCommand = !goesOn;
    let i = 0;
    while (i < line.length) {
      const rest = line.slice(i);
      const space = /^\s+/.exec(rest);
      if (space !== null) {
        out.add(space[0]);
        i += space[0].length;
        continue;
      }
      if (rest.startsWith("#")) {
        out.add(rest, "comment");
        break;
      }
      const op = /^(\|\||&&|[|;(])/.exec(rest);
      if (op !== null) {
        out.add(op[0]);
        i += op[0].length;
        atCommand = true;
        continue;
      }
      if (rest === "\\") {
        out.add(rest);
        break;
      }
      const assign = atCommand ? /^([A-Za-z_][A-Za-z0-9_]*)=/.exec(rest) : null;
      if (assign !== null) {
        out.add(assign[1] ?? "", "name");
        out.add("=");
        i += assign[0].length;
        i += word(line.slice(i), out);
        continue;
      }
      if (/^[)&]/.test(rest)) {
        out.add(rest[0] ?? "");
        i += 1;
        continue;
      }
      if (atCommand) {
        const w = /^[^\s|;&()'"]+/.exec(rest);
        if (w !== null) {
          out.add(w[0], "keyword");
          i += w[0].length;
          atCommand = false;
          continue;
        }
      }
      const flag = /^--?[A-Za-z][A-Za-z0-9-]*/.exec(rest);
      if (flag !== null && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
        out.add(flag[0], "name");
        i += flag[0].length;
        continue;
      }
      i += word(rest, out);
    }
    goesOn = line.endsWith("\\");
  }
}

/** One shell word, up to a space or an operator: its strings and `$` names coloured. */
function word(text: string, out: Parts): number {
  let i = 0;
  while (i < text.length && !/[\s|;&()]/.test(text[i] ?? "")) {
    const rest = text.slice(i);
    const quoted = /^'[^']*'?|^"(?:\\.|[^"\\])*"?/.exec(rest);
    if (quoted !== null) {
      out.add(quoted[0], "string");
      i += quoted[0].length;
      continue;
    }
    const name = /^\$(\{[^}]*\}?|[A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
    if (name !== null) {
      out.add(name[0], "name");
      i += name[0].length;
      continue;
    }
    out.add(text[i] ?? "");
    i += 1;
  }
  return i;
}

/** JSON: a string before `:` is a key (a name), others strings; numbers, `true`, `false` and `null` are literals. */
function json(code: string, out: Parts): void {
  const re = /("(?:\\.|[^"\\\n])*"?)(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)\b/g;
  let at = 0;
  for (const m of code.matchAll(re)) {
    out.add(code.slice(at, m.index));
    if (m[1] !== undefined) {
      out.add(m[1], m[2] === undefined ? "string" : "name");
      out.add(m[2] ?? "");
    } else out.add(m[0], "literal");
    at = m.index + m[0].length;
  }
  out.add(code.slice(at));
}

/** An INI or systemd file: `[Section]` is a keyword, the key before `=` a name, `#` and `;` lines comments. */
function ini(code: string, out: Parts): void {
  for (const [n, line] of code.split("\n").entries()) {
    if (n > 0) out.add("\n");
    const section = /^(\s*)(\[[^\]]*\])(.*)$/.exec(line);
    const key = /^(\s*)([^=\s#;][^=]*?)(\s*=)(.*)$/.exec(line);
    if (/^\s*[#;]/.test(line)) out.add(line, "comment");
    else if (section !== null) {
      out.add(section[1] ?? "");
      out.add(section[2] ?? "", "keyword");
      out.add(section[3] ?? "");
    } else if (key !== null) {
      out.add(key[1] ?? "");
      out.add(key[2] ?? "", "name");
      out.add(key[3] ?? "");
      out.add(key[4] ?? "");
    } else out.add(line);
  }
}

/** The code's parts in `lang`, or none when there is nothing to colour. */
export function highlight(code: string, lang: CodeLanguage): readonly CodePart[] | undefined {
  if (lang === "text") return undefined;
  const out = new Parts();
  if (lang === "sh") sh(code, out);
  else if (lang === "json") json(code, out);
  else ini(code, out);
  return out.list.some((p) => typeof p === "object") ? out.list : undefined;
}
