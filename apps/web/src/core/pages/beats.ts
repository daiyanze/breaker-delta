/**
 * The project's other beats on this site (ADR 0026, section 11; #491): the
 * masthead's beat menu and the footer's "Sister beats" list, from the
 * `sisterBeats` and `beatsDirectory` settings (through `SiteMeta`).
 *
 * The list may hold this site's own entry: it is the one whose origin is
 * the request's. The menu marks it ("You are here") and the footer leaves
 * it out. Both show only when the list names a beat other than this one,
 * so a self-hosted instance, whose list is empty, shows neither. A beat's
 * name and line are taken in the page's language, else its first; its link
 * is its front page.
 */
import type { Language, SiteMeta } from "@bd/contracts";
import type { FooterBeats, MastheadBeats } from "@bd/ui/patterns";
import { translator } from "../strings/index.ts";

export type Beats = Pick<SiteMeta, "sisterBeats" | "beatsDirectory">;

type Texts = SiteMeta["sisterBeats"][number]["name"];

function inLanguage(texts: Texts, lang: Language): string {
  return (texts.find((t) => t.lang === lang) ?? texts[0])?.text ?? "";
}

/** The beats, and this site's origin; null when no other beat is listed. */
function listed(beats: Partial<Beats> | undefined, here: string | undefined) {
  const list = beats?.sisterBeats ?? [];
  if (!list.some((b) => b.origin !== here)) return null;
  const dir = URL.parse(beats?.beatsDirectory ?? "");
  return { list, directory: dir === null ? null : { href: dir.href, host: dir.host } };
}

/** The masthead's beat menu, or undefined when the site lists no other beat. */
export function beatMenu(
  lang: Language,
  beats: Partial<Beats> | undefined,
  here: string | undefined,
): MastheadBeats | undefined {
  const found = listed(beats, here);
  if (found === null) return undefined;
  const t = translator(lang);
  const own = found.list.find((b) => b.origin === here);
  return {
    heading: t("beats.heading"),
    label:
      own === undefined
        ? t("beats.heading")
        : t("beats.label", { beat: inLanguage(own.name, lang) }),
    links: found.list.map((b) => ({
      href: `${b.origin}/`,
      name: inLanguage(b.name, lang),
      line: b === own ? t("beats.here") : inLanguage(b.line, lang),
      ...(b === own ? { current: true } : {}),
    })),
    ...(found.directory === null
      ? {}
      : {
          all: {
            href: found.directory.href,
            label: t("beats.all", { host: found.directory.host }),
          },
        }),
  };
}

/** The footer's "Sister beats", or undefined when the site lists no other beat. */
export function footerBeats(
  lang: Language,
  beats: Partial<Beats> | undefined,
  here: string | undefined,
): FooterBeats | undefined {
  const found = listed(beats, here);
  if (found === null) return undefined;
  const t = translator(lang);
  return {
    title: t("beats.sisters"),
    links: found.list
      .filter((b) => b.origin !== here)
      .map((b) => ({
        href: `${b.origin}/`,
        name: inLanguage(b.name, lang),
        line: inLanguage(b.line, lang),
      })),
    ...(found.directory === null
      ? {}
      : {
          all: {
            href: found.directory.href,
            name: t("beats.directory"),
            line: t("beats.directory.line", { host: found.directory.host }),
          },
        }),
  };
}
