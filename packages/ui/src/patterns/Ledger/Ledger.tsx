/** @jsxImportSource preact */
/**
 * The track record's rows (#131, boards 06 to 08): one wave each, with its
 * stamp, the test as it was locked, the wave's name, the evidence and the
 * dates. The ledger and the overdue tests are both this component. Past
 * `LEDGER_ROWS` rows a list with `more` folds the rest into a `<details>`,
 * which opens without JavaScript; the overdue list passes no `more` and
 * shows every row. Styles: `Ledger.css`.
 */
import type { VNode } from "preact";
import { LEDGER_ROWS } from "../../tokens/index.ts";
import { Band } from "../Band/Band.tsx";
import { Stamp, type StampProps } from "../Stamp/Stamp.tsx";
import type { StubText } from "../TicketStub/TicketStub.tsx";

export interface LedgerRowProps {
  /** Keys the row (the prediction's id). */
  id: string;
  /** Where the test stands; never loud here (TicketStub README). */
  stamp: Omit<StampProps, "loud">;
  /** The locked test, word for word, in the language it was written in. */
  criterion: StubText;
  /** The wave the test belongs to, and its page. */
  topic: StubText & { href: string };
  /** What the verdict rests on, or what the test waits for. */
  evidence?: StubText;
  /** Verdicts that were revised, oldest first: shown struck through (ADR 0013). */
  earlier?: readonly { id: string; label: string; outcome: string; reason: StubText }[];
  /** When the wave formed, the due date, when the verdict was confirmed. */
  dates: readonly string[];
}

export interface LedgerProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  rows: readonly LedgerRowProps[];
  /** The sentence in place of the rows when there is none. */
  empty: string;
  /** Fold the rows past `LEDGER_ROWS`: the button while folded, and while open. */
  more?: { showAll: string; showFewer: string };
  /** Start unfolded (the catalog's `open` state); pages leave it out. */
  open?: boolean;
}

function Row(props: { row: LedgerRowProps }): VNode {
  const { stamp, criterion, topic, evidence, earlier = [], dates } = props.row;
  return (
    <li class="Ledger-row">
      <div class="Ledger-stamp">
        <Stamp kind={stamp.kind} label={stamp.label} />
      </div>
      <div class="Ledger-main">
        <div class="Ledger-call">
          <p class="Ledger-criterion" lang={criterion.lang}>
            {criterion.text}
          </p>
          <a class="Ledger-topic" href={topic.href} lang={topic.lang}>
            {topic.text}
          </a>
          {evidence === undefined ? null : (
            <p class="Ledger-evidence" lang={evidence.lang}>
              {evidence.text}
            </p>
          )}
          {earlier.map((e) => (
            <p key={e.id} class="Ledger-evidence">
              {e.label}{" "}
              <s>
                {e.outcome} <span lang={e.reason.lang}>{e.reason.text}</span>
              </s>
            </p>
          ))}
        </div>
        <div class="Ledger-dates">
          {dates.map((date) => (
            <span key={date}>{date}</span>
          ))}
        </div>
      </div>
    </li>
  );
}

function Rows(props: { rows: readonly LedgerRowProps[] }): VNode {
  return (
    <ul class="Ledger-list">
      {props.rows.map((row) => (
        <Row key={row.id} row={row} />
      ))}
    </ul>
  );
}

export function Ledger(props: LedgerProps): VNode {
  const { rows, more } = props;
  const folded = more !== undefined && rows.length > LEDGER_ROWS;
  return (
    <Band
      id={props.id}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
    >
      <div class="Ledger">
        {rows.length === 0 ? (
          <p class="Ledger-empty">{props.empty}</p>
        ) : (
          <Rows rows={folded ? rows.slice(0, LEDGER_ROWS) : rows} />
        )}
        {folded ? (
          <details class="Ledger-more" open={props.open === true}>
            <summary class="Button">
              <span class="Ledger-showAll">{more.showAll}</span>
              <span class="Ledger-showFewer">{more.showFewer}</span>
            </summary>
            <Rows rows={rows.slice(LEDGER_ROWS)} />
          </details>
        ) : null}
      </div>
    </Band>
  );
}
