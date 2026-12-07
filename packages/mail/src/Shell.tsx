/** @jsxImportSource react */
/**
 * The frame every email shares (EmailTemplate README, board 29): the site's
 * name, a heavy rule, an optional tag, the content, and the dark footer with
 * why the reader gets this email and its links, the unsubscribe link among
 * them. 600px, one column, light only, inline styles; no images, so nothing
 * is lost with images off, and no motion. It writes no text of its own.
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import {
  BLUE,
  DARK_TEXT,
  font,
  INK,
  INK_2,
  ON_SUN,
  PAPER,
  RED,
  RULE,
  SPACE,
  SUN,
  THIN,
  WIDTH,
} from "./style.ts";

export interface Link {
  label: string;
  href: string;
}

/** What the frame shows around the content. */
export interface Frame {
  /** The email's language, as a BCP 47 tag. */
  lang: string;
  /** The subject line, also the document's title. */
  subject: string;
  /** The line an inbox shows beside the subject; not in the text version. */
  preview: string;
  /** The site's name, the wordmark. */
  siteName: string;
  /** A line under the rule: the date and the edition. */
  dateline?: string;
  /** The tag above the content, as "16 waves up, 5 new since yesterday". */
  tag?: string;
  /**
   * The tag's colour (board 50): yellow by default, red for a correction,
   * blue for an announcement.
   */
  tagTone?: "sun" | "red" | "blue";
  /**
   * A line above everything, with its link: for a reader an editor added by
   * hand, who added them and the unsubscribe link, at the top of their first
   * email (#156).
   */
  top?: { text: string; link: Link };
  /** Why the reader gets this email. */
  footer: string;
  /** The footer's links: the site, switching editions, unsubscribing. */
  links: Link[];
}

/** One content block: a row of the frame's table. */
export function Block({
  children,
  last = false,
  ruled = false,
}: {
  children: ReactNode;
  last?: boolean;
  ruled?: boolean;
}): ReactElement {
  const style: CSSProperties = {
    padding: `${SPACE.lg} ${SPACE.xl} ${last ? SPACE.xl : 0}`,
  };
  return (
    <tr>
      <td style={style}>
        {ruled ? (
          <div style={{ borderTop: `${THIN} solid ${INK}`, paddingTop: SPACE.md }}>{children}</div>
        ) : (
          children
        )}
      </td>
    </tr>
  );
}

/** A link drawn as the ink button. */
export function Button({ link }: { link: Link }): ReactElement {
  return (
    <a
      href={link.href}
      style={{
        display: "inline-block",
        background: INK,
        color: PAPER,
        ...font("button"),
        padding: `${SPACE.sm} ${SPACE.md}`,
        textDecoration: "none",
      }}
    >
      {link.label}
    </a>
  );
}

/** A link in running text. */
export function TextLink({ link }: { link: Link }): ReactElement {
  return (
    <a href={link.href} style={{ color: INK, ...font("label") }}>
      {link.label}
    </a>
  );
}

const TONES = {
  sun: { background: SUN, color: ON_SUN },
  red: { background: RED, color: PAPER },
  blue: { background: BLUE, color: PAPER },
} as const;

export function Shell({ frame, children }: { frame: Frame; children: ReactNode }): ReactElement {
  const small = font("small");
  const tone = TONES[frame.tagTone ?? "sun"];
  return (
    <html lang={frame.lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width" />
        <meta name="color-scheme" content="light" />
        <title>{frame.subject}</title>
      </head>
      <body style={{ margin: 0, padding: 0, background: PAPER }}>
        <div data-skip-in-text="true" style={{ display: "none", overflow: "hidden", maxHeight: 0 }}>
          {frame.preview}
        </div>
        <table
          role="presentation"
          width={WIDTH}
          cellPadding={0}
          cellSpacing={0}
          align="center"
          style={{ width: WIDTH, maxWidth: "100%", background: PAPER, color: INK, ...font("body") }}
        >
          <tbody>
            {frame.top ? (
              <tr>
                <td
                  style={{
                    padding: `${SPACE.sm} ${SPACE.xl}`,
                    borderBottom: `${THIN} solid ${INK}`,
                    ...small,
                    color: INK,
                  }}
                >
                  {frame.top.text}{" "}
                  <a href={frame.top.link.href} style={{ color: INK }}>
                    {frame.top.link.label}
                  </a>
                </td>
              </tr>
            ) : null}
            <tr>
              <td style={{ padding: `${SPACE.lg} ${SPACE.xl} 0` }}>
                <p style={{ margin: 0, ...font("clip-headline"), fontWeight: 900, color: INK }}>
                  {frame.siteName}
                </p>
              </td>
            </tr>
            <tr>
              <td style={{ padding: `${SPACE.md} ${SPACE.xl} 0` }}>
                <div style={{ borderTop: `${RULE} solid ${INK}`, lineHeight: 0, fontSize: 0 }}>
                  &nbsp;
                </div>
                {frame.dateline ? (
                  <p style={{ margin: `${SPACE.xs} 0 0`, ...small, color: INK_2 }}>
                    {frame.dateline}
                  </p>
                ) : null}
              </td>
            </tr>
            {frame.tag ? (
              <tr>
                <td style={{ padding: `${SPACE.lg} ${SPACE.xl} 0` }}>
                  <span
                    style={{
                      display: "inline-block",
                      ...tone,
                      ...font("label"),
                      padding: `${SPACE.xs} ${SPACE.sm}`,
                    }}
                  >
                    {frame.tag}
                  </span>
                </td>
              </tr>
            ) : null}
            {children}
            <tr>
              <td
                style={{
                  background: INK,
                  color: DARK_TEXT,
                  padding: `${SPACE.lg} ${SPACE.xl}`,
                  ...small,
                }}
              >
                <p style={{ margin: `0 0 ${SPACE.sm}` }}>{frame.footer}</p>
                <p style={{ margin: 0 }}>
                  {frame.links.map((link, i) => (
                    <span key={link.href}>
                      {i > 0 ? " · " : null}
                      <a href={link.href} style={{ color: DARK_TEXT }}>
                        {link.label}
                      </a>
                    </span>
                  ))}
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
