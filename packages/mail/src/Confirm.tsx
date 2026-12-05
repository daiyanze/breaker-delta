/** @jsxImportSource react */
/**
 * The "confirm subscription" email (#273, board 29; ADR 0020, section 7):
 * the site's name, a heavy rule, one sentence as the heading, what the
 * reader asked for, one button, a note on the link's life, and the dark
 * footer. 600px, one column, light only, inline styles with literal values
 * from `@bd/ui/tokens`: Gmail strips CSS variables and web fonts, so every
 * font stack ends in Georgia or the system's own fonts. Every piece of text
 * comes in `data`; the template writes none of its own.
 */
import type { ReactElement } from "react";
import { DARK_TEXT, font, INK, INK_2, PAPER, RULE, SPACE, WIDTH } from "./style.ts";

/** The confirm email's text, one entry per language in the pipeline's string table. */
export interface ConfirmStrings {
  /** The subject line, also the document's title. */
  subject: string;
  /** The line an inbox shows beside the subject; not in the text version. */
  preview: string;
  /** "One click and the morning edition is yours." */
  title: string;
  /** What the reader asked for and what comes next. */
  text: string;
  /** The button's label: "Confirm my subscription". */
  button: string;
  /** The link's life, and what to do if the reader did not ask. */
  note: string;
  /** The footer's line: why this site writes. */
  footer: string;
}

export interface ConfirmData extends ConfirmStrings {
  /** The email's language, as a BCP 47 tag. */
  lang: string;
  /** The site's name, the wordmark: the `siteName` setting. */
  siteName: string;
  /** The confirmation link. */
  href: string;
  /** The site's address, linked in the footer. */
  siteHref: string;
  /** How the footer writes the address: "breakerdelta.com". */
  siteLabel: string;
}

export function Confirm({ data }: { data: ConfirmData }): ReactElement {
  const body = font("body");
  const small = font("small");
  return (
    <html lang={data.lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width" />
        <meta name="color-scheme" content="light" />
        <title>{data.subject}</title>
      </head>
      <body style={{ margin: 0, padding: 0, background: PAPER }}>
        <div data-skip-in-text="true" style={{ display: "none", overflow: "hidden", maxHeight: 0 }}>
          {data.preview}
        </div>
        <table
          role="presentation"
          width={WIDTH}
          cellPadding={0}
          cellSpacing={0}
          align="center"
          style={{ width: WIDTH, maxWidth: "100%", background: PAPER, color: INK, ...body }}
        >
          <tbody>
            <tr>
              <td style={{ padding: `${SPACE.lg} ${SPACE.xl} 0` }}>
                <p style={{ margin: 0, ...font("clip-headline"), fontWeight: 900, color: INK }}>
                  {data.siteName}
                </p>
              </td>
            </tr>
            <tr>
              <td style={{ padding: `${SPACE.md} ${SPACE.xl} 0` }}>
                <div style={{ borderTop: `${RULE} solid ${INK}`, lineHeight: 0, fontSize: 0 }}>
                  &nbsp;
                </div>
              </td>
            </tr>
            <tr>
              <td style={{ padding: `${SPACE.lg} ${SPACE.xl} ${SPACE.xl}` }}>
                <h1 style={{ margin: `0 0 ${SPACE.md}`, ...font("section"), color: INK }}>
                  {data.title}
                </h1>
                <p style={{ margin: `0 0 ${SPACE.lg}`, ...body }}>{data.text}</p>
                <a
                  href={data.href}
                  style={{
                    display: "inline-block",
                    background: INK,
                    color: PAPER,
                    ...font("button"),
                    lineHeight: "48px",
                    padding: `0 ${SPACE.md}`,
                    textDecoration: "none",
                  }}
                >
                  {data.button}
                </a>
                <p style={{ margin: `${SPACE.lg} 0 0`, ...small, color: INK_2 }}>{data.note}</p>
              </td>
            </tr>
            <tr>
              <td
                style={{
                  background: INK,
                  color: DARK_TEXT,
                  padding: `${SPACE.lg} ${SPACE.xl}`,
                  ...small,
                }}
              >
                {data.footer}{" "}
                <a href={data.siteHref} style={{ color: DARK_TEXT }}>
                  {data.siteLabel}
                </a>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
