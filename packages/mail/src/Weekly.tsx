/** @jsxImportSource react */
/**
 * The weekly edition, Mondays (#143, board 29): how many waves formed and
 * how many are still up, a bar chart of the waves formed each day, the seven
 * tallest waves of the week, and the verdicts that came due. The chart is a
 * table of filled cells with each day's name and count as text, so it reads
 * with images off. Every piece of text comes in `data` already written.
 */
import type { ReactElement } from "react";
import { Kicker, type WaveLine, WaveRows } from "./Morning.tsx";
import { Block, type Frame, type Link, Shell, TextLink } from "./Shell.tsx";
import { font, HAIR, INK, INK_2, SPACE, THIN } from "./style.ts";

/** The tallest bar, in pixels: the chart's height. */
const CHART = 96;

export interface WeeklyData extends Frame {
  sea: {
    title: string;
    /** One line on the week: the roughest day. */
    text: string;
    /** Seven days, oldest first. */
    days: { name: string; count: number; label: string }[];
  };
  tallest: { title: string; waves: WaveLine[] } | null;
  verdicts: {
    title: string;
    text: string;
    items: { title: string; text: string; outcome: string }[];
    /** "4 more are due next week"; null when none. */
    next: string | null;
    link: Link;
  };
  now: Link;
}

function Chart({ days }: { days: WeeklyData["sea"]["days"] }): ReactElement {
  const top = Math.max(1, ...days.map((d) => d.count));
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
      <tbody>
        <tr>
          {days.map((d) => (
            <td key={d.name} width="14%" valign="bottom" align="center" height={CHART}>
              <div style={{ ...font("small"), color: INK_2, paddingBottom: SPACE.xs }}>
                {d.label}
              </div>
              <div
                style={{
                  width: "60%",
                  height: Math.round((CHART * d.count) / top),
                  background: INK,
                  lineHeight: 0,
                  fontSize: 0,
                }}
              />
            </td>
          ))}
        </tr>
        <tr>
          {days.map((d) => (
            <td
              key={d.name}
              width="14%"
              align="center"
              style={{
                ...font("small"),
                color: INK,
                paddingTop: SPACE.xs,
                borderTop: `${THIN} solid ${HAIR}`,
              }}
            >
              {d.name}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function Weekly({ data }: { data: WeeklyData }): ReactElement {
  const { sea, tallest, verdicts } = data;
  return (
    <Shell frame={data}>
      <Block>
        <Kicker>{sea.title}</Kicker>
        <p style={{ margin: `0 0 ${SPACE.md}`, ...font("body") }}>{sea.text}</p>
        <Chart days={sea.days} />
      </Block>
      {tallest ? (
        <Block ruled>
          <Kicker>{tallest.title}</Kicker>
          <WaveRows waves={tallest.waves} />
        </Block>
      ) : null}
      <Block ruled>
        <Kicker>{verdicts.title}</Kicker>
        <p style={{ margin: `0 0 ${SPACE.md}`, ...font("body") }}>{verdicts.text}</p>
        {verdicts.items.map((v) => (
          <p key={v.title} style={{ margin: `0 0 ${SPACE.sm}`, ...font("body") }}>
            <strong>{v.title}</strong> {v.text} <strong>{v.outcome}</strong>
          </p>
        ))}
        {verdicts.next ? (
          <p style={{ margin: `0 0 ${SPACE.md}`, ...font("small"), color: INK_2 }}>
            {verdicts.next}
          </p>
        ) : null}
        <TextLink link={verdicts.link} />
      </Block>
      <Block ruled last>
        <TextLink link={data.now} />
      </Block>
    </Shell>
  );
}
