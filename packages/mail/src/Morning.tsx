/** @jsxImportSource react */
/**
 * The morning edition (#143, board 29): the wave-count tag, the tallest
 * wave with its summary when one may be shown, four "Also up" waves, the
 * verdicts due today, one line on the ebb, and the footer's links to switch
 * to weekly and to unsubscribe. Every piece of text, numbers included, comes
 * in `data` already written: the pipeline picks the reader's language and
 * leaves out a summary published as unverified.
 */
import type { ReactElement } from "react";
import { Block, Button, type Frame, type Link, Shell, TextLink } from "./Shell.tsx";
import { font, HAIR, INK, INK_2, SPACE, THIN } from "./style.ts";

/** A wave in a list: its height, its name and one line about it. */
export interface WaveLine {
  height: string;
  title: string;
  meta: string;
  href: string;
}

export interface MorningData extends Frame {
  lead: {
    /** "Tallest wave this morning". */
    kicker: string;
    title: string;
    height: string;
    /** The summary's text; null when there is none to show. */
    summary: string | null;
    /** Sources, echoes and the change, and who wrote the summary. */
    meta: string;
    link: Link;
  } | null;
  also: { title: string; waves: WaveLine[] } | null;
  verdicts: { title: string; lines: string[]; link: Link } | null;
  /** One line on the ebb; null when nothing went flat. */
  ebb: string | null;
  front: Link;
}

export function WaveRows({ waves }: { waves: WaveLine[] }): ReactElement {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
      <tbody>
        {waves.map((w) => (
          <tr key={w.href}>
            <td
              width={64}
              valign="top"
              style={{
                ...font("clip-headline"),
                fontWeight: 900,
                color: INK,
                padding: `${SPACE.sm} 0`,
                borderTop: `${THIN} solid ${HAIR}`,
              }}
            >
              {w.height}
            </td>
            <td
              valign="top"
              style={{ padding: `${SPACE.sm} 0`, borderTop: `${THIN} solid ${HAIR}` }}
            >
              <a href={w.href} style={{ color: INK, textDecoration: "none", ...font("label") }}>
                {w.title}
              </a>
              <p style={{ margin: `${SPACE.xs} 0 0`, ...font("small"), color: INK_2 }}>{w.meta}</p>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Kicker({ children }: { children: string }): ReactElement {
  return <p style={{ margin: `0 0 ${SPACE.sm}`, ...font("kicker"), color: INK_2 }}>{children}</p>;
}

export function Morning({ data }: { data: MorningData }): ReactElement {
  const { lead, also, verdicts } = data;
  return (
    <Shell frame={data}>
      {lead ? (
        <Block>
          <Kicker>{lead.kicker}</Kicker>
          <p
            style={{ margin: `0 0 ${SPACE.sm}`, ...font("wave-number"), lineHeight: 1, color: INK }}
          >
            {lead.height}
          </p>
          <h1 style={{ margin: `0 0 ${SPACE.md}`, ...font("section"), color: INK }}>
            {lead.title}
          </h1>
          {lead.summary ? (
            <p style={{ margin: `0 0 ${SPACE.sm}`, ...font("body") }}>{lead.summary}</p>
          ) : null}
          <p style={{ margin: `0 0 ${SPACE.md}`, ...font("small"), color: INK_2 }}>{lead.meta}</p>
          <Button link={lead.link} />
        </Block>
      ) : null}
      {also ? (
        <Block ruled>
          <Kicker>{also.title}</Kicker>
          <WaveRows waves={also.waves} />
        </Block>
      ) : null}
      {verdicts ? (
        <Block ruled>
          <Kicker>{verdicts.title}</Kicker>
          {verdicts.lines.map((line) => (
            <p key={line} style={{ margin: `0 0 ${SPACE.sm}`, ...font("body") }}>
              {line}
            </p>
          ))}
          <TextLink link={verdicts.link} />
        </Block>
      ) : null}
      <Block ruled last>
        {data.ebb ? (
          <p style={{ margin: `0 0 ${SPACE.md}`, ...font("body"), color: INK_2 }}>{data.ebb}</p>
        ) : null}
        <TextLink link={data.front} />
      </Block>
    </Shell>
  );
}
