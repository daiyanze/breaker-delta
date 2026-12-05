/**
 * The emails the pipeline renders (#273; ADR 0020, section 7): it picks the
 * reader's entry of `MAIL_STRINGS` and passes it to the `@bd/mail` template
 * with the links. Sending is not here: the subscribe flow (#81) and the
 * digest (#83) send what this renders.
 */
import type { Language } from "@bd/contracts";
import { type Rendered, renderConfirm } from "@bd/mail";
import { MAIL_STRINGS } from "./mail-strings.ts";

export interface ConfirmInput {
  lang: Language;
  /** The `siteName` setting. */
  siteName: string;
  /** The site's origin, `https://breakerdelta.com`. */
  origin: string;
  /** The confirmation link. */
  href: string;
}

/** The "confirm subscription" email in the reader's language. */
export function confirmEmail(input: ConfirmInput): Promise<Rendered> {
  return renderConfirm({
    ...MAIL_STRINGS[input.lang],
    lang: input.lang,
    siteName: input.siteName,
    href: input.href,
    siteHref: input.origin,
    siteLabel: new URL(input.origin).host,
  });
}
