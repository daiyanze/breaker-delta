/** @jsxImportSource preact */
/**
 * "What happened" (#127, boards 03, 04 and 51): the topic page's summary in
 * a band, or the note that stands in its place when the summary is
 * withdrawn or there is none yet. A summary always comes with the line that
 * says a model wrote it. All text is finished text. Styles:
 * `WhatHappened.css`.
 */
import type { VNode } from "preact";
import { Notice } from "../../primitives/Notice/Notice.tsx";
import { Band } from "../Band/Band.tsx";
import { NewsImage, type NewsImageProps } from "../NewsImage/NewsImage.tsx";

/** A text with its own language. */
export interface SummaryText {
  text: string;
  lang: string;
}

/** A link to the summary in another language: that language's own name, and where it is. */
export interface SummaryLink extends SummaryText {
  href: string;
}

export interface SummaryLabel {
  kind: "unverified" | "unread";
  text: string;
}

/** A summary as readers see it. */
export interface PublishedSummary {
  kind: "published";
  /** Unverified first when both show (board 51). */
  labels: readonly SummaryLabel[];
  /** The site's words under an "unverified" label. */
  caution?: string;
  /** Newest first. */
  corrections: readonly { id: string; title: string; text: SummaryText; kept: string }[];
  /** The model's text. */
  body: SummaryText;
  /** Which version this is and when it was written. */
  version: string;
  /** Why this version was written. */
  reason: SummaryText;
  /** What the summary rests on, when not on the sources' articles. */
  basis?: string;
  /** Who wrote the summary and what code decided, and where that is explained. */
  model: { text: string; link: { href: string; text: string } };
  /** The versions before this one, newest first; left out when there are none. */
  earlier?: {
    name: string;
    versions: readonly { version: number; text: string; reason: SummaryText; corrected?: string }[];
    /** Starts unfolded, for the catalog; pages leave it out. */
    open?: boolean;
  };
}

/** What stands in the place of a summary that is not there. */
export interface SummaryNotice {
  kind: "withdrawn" | "none";
  lead: string;
  text: SummaryText;
}

export interface WhatHappenedProps {
  /** Unique on the page, as a band's. */
  id: string;
  name: string;
  /** Under the name, with a summary only. */
  note?: string;
  /** The line with the links to the other languages, in pieces. */
  also?: readonly (string | SummaryLink)[];
  summary: PublishedSummary | SummaryNotice;
  /** The news image in the rail, under the heading (ADR 0031, section 4); left out while the site shows none. */
  image?: NewsImageProps;
}

/** Between two sentences: a full-width stop brings its own space. */
const gap = (sentence: string) => (/[。）]$/.test(sentence) ? "" : " ");

function Published(s: PublishedSummary): VNode {
  const unverified = s.labels.some((l) => l.kind === "unverified");
  return (
    <div class="WhatHappened">
      {s.labels.length === 0 ? null : (
        <ul class="WhatHappened-labels">
          {s.labels.map((l) => (
            <li key={l.kind} class="WhatHappened-label" data-kind={l.kind}>
              {l.text}
            </li>
          ))}
        </ul>
      )}
      {s.caution === undefined ? null : <p class="WhatHappened-aside">{s.caution}</p>}
      {s.corrections.map((c) => (
        <Notice key={c.id} correction={{ title: c.title, text: c.text, kept: c.kept }} />
      ))}
      <p
        class={unverified ? "WhatHappened-body" : "WhatHappened-body WhatHappened-drop"}
        lang={s.body.lang}
      >
        {s.body.text}
      </p>
      <p class="WhatHappened-small">
        {s.version}
        {gap(s.version)}
        <span lang={s.reason.lang}>{s.reason.text}</span>
      </p>
      <p class="WhatHappened-small WhatHappened-model">
        {s.basis === undefined ? null : s.basis + gap(s.basis)}
        {s.model.text}
        {gap(s.model.text)}
        <a class="WhatHappened-link" href={s.model.link.href}>
          {s.model.link.text}
        </a>
      </p>
      {s.earlier === undefined ? null : (
        <details class="WhatHappened-earlier" open={s.earlier.open === true}>
          <summary class="WhatHappened-toggle">{s.earlier.name}</summary>
          <ol class="WhatHappened-versions">
            {s.earlier.versions.map((v) => (
              <li key={v.version}>
                {v.text}
                {gap(v.text)}
                <span lang={v.reason.lang}>{v.reason.text}</span>
                {v.corrected === undefined ? null : gap(v.reason.text) + v.corrected}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

export function WhatHappened(props: WhatHappenedProps): VNode {
  const { summary, also, image } = props;
  const links =
    also === undefined ? null : (
      <p class="WhatHappened-also">
        {also.map((piece) =>
          typeof piece === "string" ? (
            piece
          ) : (
            <a
              key={piece.lang}
              class="WhatHappened-link"
              href={piece.href}
              hreflang={piece.lang}
              lang={piece.lang}
            >
              {piece.text}
            </a>
          ),
        )}
      </p>
    );
  return (
    <Band
      id={props.id}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
      rail={
        image === undefined ? (
          links
        ) : (
          <div class="WhatHappened-rail">
            <NewsImage {...image} />
            {links}
          </div>
        )
      }
    >
      {summary.kind === "published" ? (
        <Published {...summary} />
      ) : (
        <div class="WhatHappened">
          <p class="WhatHappened-aside" data-kind={summary.kind}>
            <strong>{summary.lead}</strong>
            {gap(summary.lead)}
            <span lang={summary.text.lang}>{summary.text.text}</span>
          </p>
        </div>
      )}
    </Band>
  );
}
