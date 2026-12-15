import type { Language } from "@bd/contracts";

/** A date as a stamp shows it, in the page's language and the site's time zone: "Nov 26". */
export function stampDate(at: string, lang: Language, timeZone: string): string {
  return new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", timeZone }).format(
    Date.parse(at),
  );
}
