/** @jsxImportSource preact */
/**
 * The ticket stub (#115, `design/system/components/TicketStub`): a wave's
 * 14-day test, in a dashed frame, with its stamp. Small on the front page
 * (side by side, in `TicketStubs`), large on the topic page with the
 * day ticks and the test's hash. The test is in the language it was written
 * in; every other text is finished text in the page's language. Stamped
 * on the topic page (#151, board 44), the large stub also gives the
 * verdict's reason and, when it was revised, each earlier ruling struck
 * through (ADR 0013). Hovering
 * the stub wobbles its stamp. Styles: `TicketStub.css`.
 */
import type { VNode } from "preact";
import { Stamp, type StampProps } from "../Stamp/Stamp.tsx";

/** A text and the BCP 47 tag of the language it is in. */
export interface StubText {
  text: string;
  lang: string;
}

export interface TicketStubProps {
  /** Small on the front page (the default), large on the topic page. */
  size?: "small" | "large";
  stamp: StampProps;
  /** The locked test, word for word, in the language it was written in. */
  criterion: StubText;
  /** The wave the test belongs to; the front page links each stub to it. */
  topic?: StubText & { href: string };
  /**
   * How far the 14 days have gone: "Day 7 of 14" as `label`. A large stub
   * draws a tick per day, the days gone filled. A stub with a verdict has
   * none; it has `note` instead.
   */
  progress?: { day: number; days: number; label: string };
  /**
   * The verdict's reason, after the test, in the language it was written
   * in (board 44: "It did. It peaked at 188 on Nov 9").
   */
  reason?: StubText;
  /**
   * The rulings a revision replaced, oldest first (ADR 0013): each shown
   * struck through after its `label` ("Ruled Nov 20, changed Nov 28:"), as
   * its `outcome` ("Undecided.") and its reason in its own language.
   */
  earlier?: readonly { id: string; label: string; outcome: string; reason?: StubText }[];
  /** A line after the progress: on the large stub, that code locked the test, or who ruled when. */
  note?: string;
  /** The large stub's last line: the test's hash and when it was registered. */
  hash?: string;
}

/**
 * The tick drawing of board 03: one 10-wide bar every 22, in a 30-high
 * `viewBox` (312 wide for 14 days), its lines 2 wide. The drawing scales;
 * `TicketStub.css` caps it at the board's width. It is hidden from screen
 * readers: the day in bold right after it says the same.
 */
function Ticks(props: { day: number; days: number }): VNode {
  const step = 22;
  const width = props.days * step + 4;
  return (
    <svg class="TicketStub-ticks" viewBox={`0 0 ${width} 30`} aria-hidden="true">
      {Array.from({ length: props.days }, (_, k) => (
        <rect
          key={k}
          class={k < props.day ? "TicketStub-tick TicketStub-tick--gone" : "TicketStub-tick"}
          x={4 + k * step}
          y={2}
          width={10}
          height={26}
          stroke-width={2}
        />
      ))}
    </svg>
  );
}

/**
 * The space after `text`: none after CJK or full-width punctuation (a colon,
 * a stop, a bracket), which brings its own. Full-width digits and letters and
 * half-width katakana are not punctuation and keep the space.
 */
const gap = (text: string) =>
  /[\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]$/.test(text) ? "" : " ";

export function TicketStub(props: TicketStubProps): VNode {
  const size = props.size ?? "small";
  const { progress, reason, earlier = [] } = props;
  return (
    <article class="TicketStub" data-size={size}>
      <Stamp {...props.stamp} />
      <p class="TicketStub-criterion" lang={props.criterion.lang}>
        {props.criterion.text}
      </p>
      {reason === undefined ? null : (
        <p class="TicketStub-reason" lang={reason.lang}>
          {reason.text}
        </p>
      )}
      {earlier.map((e) => (
        <p key={e.id} class="TicketStub-small">
          {e.label}
          {gap(e.label)}
          <s>
            {e.outcome}
            {e.reason === undefined ? null : (
              <>
                {gap(e.outcome)}
                <span lang={e.reason.lang}>{e.reason.text}</span>
              </>
            )}
          </s>
        </p>
      ))}
      {props.topic === undefined ? null : (
        <a class="TicketStub-topic" href={props.topic.href} lang={props.topic.lang}>
          {props.topic.text}
        </a>
      )}
      {progress !== undefined && size === "large" ? (
        // Board 03: the ticks, then the day in bold with the note after it.
        <>
          <Ticks day={progress.day} days={progress.days} />
          <p class="TicketStub-day">
            <strong>{progress.label}</strong>
            {props.note === undefined ? null : ` ${props.note}`}
          </p>
        </>
      ) : (
        <>
          {progress === undefined ? null : <p class="TicketStub-small">{progress.label}</p>}
          {props.note === undefined ? null : <p class="TicketStub-small">{props.note}</p>}
        </>
      )}
      {props.hash === undefined ? null : <p class="TicketStub-small">{props.hash}</p>}
    </article>
  );
}
