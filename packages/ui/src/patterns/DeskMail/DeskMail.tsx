/** @jsxImportSource preact */
/**
 * The desk's Mail tab (#156, board 49; `design/system/components/DeskTabs`,
 * the email templates of board 50 and their fields on board 52): six
 * blocks under the tab's title, in the board's order.
 *
 * - The next edition, in a frame (yellow while it is held): when it goes
 *   out and to how many, Preview (a new window), Send me a test (asks for
 *   the address on the page drawn again), Hold or Release. Nothing in it
 *   is written by hand.
 * - Write an email: the composer island (`MailComposer.island.tsx`).
 * - Delivery: one form, the method, sender, time, weekday and zone, the
 *   SMTP values the configuration sets (read only, shown with SMTP picked),
 *   and the domain check with its button.
 * - Recent sends: a table, rows stacked under the two-column width.
 * - Subscribers: the four counts in a row, Find, the person found with
 *   their two actions (or the question before a delete), the export of the
 *   list, then "Add people by hand" (`MailAdd.island.tsx`) and what the
 *   last add did.
 *
 * Every form posts to the page's paths; the page passes finished text.
 * Styles: `DeskMail.css`.
 */
import type { VNode } from "preact";
import MailAdd, { type MailAddProps } from "./MailAdd.island.tsx";
import MailComposer, { type MailComposerProps } from "./MailComposer.island.tsx";

export type { MailAddProps } from "./MailAdd.island.tsx";
export type {
  MailComposerAudience,
  MailComposerProps,
  MailComposerTemplate,
  MailDraftValue,
} from "./MailComposer.island.tsx";

export interface DeskMailNotice {
  text: string;
  alert: boolean;
}

export interface DeskMailChoice {
  value: string;
  label: string;
}

export interface DeskMailProps {
  /** A sentence instead of the blocks' actions: mail is not available here. */
  unavailable?: string;
  next: {
    title: string;
    note: string;
    /** "The morning edition, tomorrow at 08:00". */
    when: string;
    /** "To 1,284 people. Asia/Tokyo time." */
    to: string;
    held: boolean;
    preview: { action: string; lang: string; label: string };
    /** Where "Send me a test" goes: the tab drawn again with the address field. */
    test: { action: string; fields: Readonly<Record<string, string>>; label: string };
    hold: { action: string; label: string };
    /** The address field the test asks for, once asked. */
    asking?: { action: string; label: string; go: string; cancel: { href: string; label: string } };
    small: string;
    notice?: DeskMailNotice;
  };
  write: { title: string; note: string; composer: MailComposerProps };
  delivery: {
    title: string;
    note: string;
    action: string;
    version: string;
    method: { label: string; value: string; options: readonly DeskMailChoice[] };
    fromName: { label: string; value: string };
    fromAddress: { label: string; value: string };
    replyTo: { label: string; value: string };
    time: { label: string; value: string };
    weekday: { label: string; value: string; options: readonly DeskMailChoice[] };
    zone: { label: string; value: string; options: readonly string[] };
    smtp: { title: string; lines: readonly { label: string; value: string }[]; note: string };
    domain: {
      label: string;
      lines: readonly { text: string; ok: boolean | null }[];
      /** "Checked today at 07:55". */
      checked?: string;
      button: { label: string; action: string };
    };
    small: string;
    save: string;
    notice?: DeskMailNotice;
  };
  sends: {
    title: string;
    note: string;
    /** The seven column headings. */
    heads: readonly string[];
    rows: readonly { cells: readonly string[]; held: boolean }[];
    empty: string;
  };
  subscribers: {
    title: string;
    note: string;
    counts: readonly { number: string; label: string }[];
    find: { action: string; label: string; button: string; value: string };
    person?: {
      email: string;
      line: string;
      id: string;
      export: { action: string; label: string };
      delete: { action: string; label: string };
      /** "Resume sending", for a paused confirmed address only. */
      resume?: { action: string; label: string };
      note: string;
    };
    ask?: {
      text: string;
      action: string;
      id: string;
      yes: string;
      cancel: { href: string; label: string };
    };
    notice?: DeskMailNotice;
    exportList: { action: string; label: string };
    add: {
      title: string;
      note: string;
      form: MailAddProps;
      notice?: DeskMailNotice;
      /** What the last add did: lines, and the addresses it skipped. */
      lists?: readonly { label: string; items: readonly string[] }[];
    };
  };
}

function Notice(props: { notice: DeskMailNotice | undefined }): VNode | null {
  if (props.notice === undefined) return null;
  return (
    <p class="DeskMail-notice" data-alert={props.notice.alert ? "true" : "false"} role="status">
      {props.notice.text}
    </p>
  );
}

const hiddenFields = (fields: Readonly<Record<string, string>>) =>
  Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));

function Head(props: { title: string; note: string }): VNode {
  return (
    <div class="DeskMail-head">
      <h2 class="DeskMail-title">{props.title}</h2>
      <p class="DeskMail-note">{props.note}</p>
    </div>
  );
}

function Next(props: DeskMailProps["next"] & { off: boolean }): VNode {
  return (
    <section class="DeskMail-block">
      <Head title={props.title} note={props.note} />
      <div class="DeskMail-next" data-held={props.held ? "true" : "false"}>
        <p class="DeskMail-when">{props.when}</p>
        <p class="DeskMail-to">{props.to}</p>
        <Notice notice={props.notice} />
        {props.off ? null : (
          <div class="DeskMail-actions">
            <form method="get" action={props.preview.action} target="_blank" rel="noopener">
              <input type="hidden" name="lang" value={props.preview.lang} />
              <button type="submit" class="Button">
                {props.preview.label}
              </button>
            </form>
            <form method="get" action={props.test.action}>
              {hiddenFields(props.test.fields)}
              <button type="submit" class="Button">
                {props.test.label}
              </button>
            </form>
            <form method="post" action={props.hold.action}>
              <button type="submit" class="Button">
                {props.hold.label}
              </button>
            </form>
          </div>
        )}
        {props.asking === undefined || props.off ? null : (
          <form class="DeskMail-row DeskMail-ask" method="post" action={props.asking.action}>
            <div class="DeskMail-field">
              <label class="DeskMail-label" for="DeskMail-test-to">
                {props.asking.label}
              </label>
              <input
                id="DeskMail-test-to"
                class="DeskMail-control"
                type="email"
                name="to"
                autocomplete="email"
                required
              />
            </div>
            <div class="DeskMail-actions">
              <button type="submit" class="Button">
                {props.asking.go}
              </button>
              <a class="DeskMail-cancel" href={props.asking.cancel.href}>
                {props.asking.cancel.label}
              </a>
            </div>
          </form>
        )}
      </div>
      <p class="DeskMail-small">{props.small}</p>
    </section>
  );
}

function Delivery(props: DeskMailProps["delivery"]): VNode {
  const text = (
    id: string,
    f: { label: string; value: string },
    type: "text" | "email" | "time" = "text",
  ) => (
    <div class="DeskMail-field">
      <label class="DeskMail-label" for={`DeskMail-${id}`}>
        {f.label}
      </label>
      <input
        id={`DeskMail-${id}`}
        class="DeskMail-control"
        // Preact's types tie each `type` to its own attributes; these three share them.
        type={type as "text"}
        name={id}
        value={f.value}
        {...(type === "email" ? { autocomplete: "off" } : {})}
      />
    </div>
  );
  const select = (
    id: string,
    f: { label: string; value: string },
    options: readonly DeskMailChoice[],
  ) => (
    <div class="DeskMail-field">
      <label class="DeskMail-label" for={`DeskMail-${id}`}>
        {f.label}
      </label>
      <select id={`DeskMail-${id}`} class="DeskMail-control" name={id}>
        {options.map((o) => (
          <option key={o.value} value={o.value} selected={o.value === f.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return (
    <section class="DeskMail-block">
      <Head title={props.title} note={props.note} />
      <Notice notice={props.notice} />
      <form class="DeskMail-delivery" method="post" action={props.action}>
        <input type="hidden" name="version" value={props.version} />
        {select("method", props.method, props.method.options)}
        <div class="DeskMail-smtp">
          <p class="DeskMail-label">{props.smtp.title}</p>
          <dl class="DeskMail-lines">
            {props.smtp.lines.map((l) => (
              <div class="DeskMail-line" key={l.label}>
                <dt>{l.label}</dt>
                <dd>{l.value}</dd>
              </div>
            ))}
          </dl>
          <p class="DeskMail-small">{props.smtp.note}</p>
        </div>
        <div class="DeskMail-grid">
          {text("fromName", props.fromName)}
          {text("fromAddress", props.fromAddress, "email")}
          {text("sendTime", props.time, "time")}
          {select("weeklyDay", props.weekday, props.weekday.options)}
          {select(
            "timeZone",
            props.zone,
            props.zone.options.map((z) => ({ value: z, label: z })),
          )}
          {text("replyTo", props.replyTo, "email")}
        </div>
        <div class="DeskMail-domain">
          <p class="DeskMail-label">{props.domain.label}</p>
          <ul class="DeskMail-checks">
            {props.domain.lines.map((l) => (
              <li
                key={l.text}
                class="DeskMail-check"
                data-ok={l.ok === null ? "unknown" : l.ok ? "true" : "false"}
              >
                {l.text}
              </li>
            ))}
          </ul>
          <div class="DeskMail-row">
            {props.domain.checked === undefined ? null : (
              <span class="DeskMail-small">{props.domain.checked}</span>
            )}
            <button type="submit" class="Button" formAction={props.domain.button.action}>
              {props.domain.button.label}
            </button>
          </div>
        </div>
        <p class="DeskMail-small">{props.small}</p>
        <div>
          <button type="submit" class="Button" data-variant="solid">
            {props.save}
          </button>
        </div>
      </form>
    </section>
  );
}

function Sends(props: DeskMailProps["sends"]): VNode {
  return (
    <section class="DeskMail-block">
      <Head title={props.title} note={props.note} />
      <table class="DeskMail-sends">
        <thead>
          <tr>
            {props.heads.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.length === 0 ? (
            <tr>
              <td colSpan={props.heads.length}>{props.empty}</td>
            </tr>
          ) : (
            props.rows.map((r, i) => (
              <tr key={i} data-held={r.held ? "true" : "false"}>
                {r.cells.map((c, j) => (
                  <td key={j} data-label={props.heads[j] ?? ""}>
                    {c}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}

function Subscribers(props: DeskMailProps["subscribers"] & { off: boolean }): VNode {
  return (
    <section class="DeskMail-block">
      <Head title={props.title} note={props.note} />
      <ul class="DeskMail-counts">
        {props.counts.map((c) => (
          <li class="DeskMail-count" key={c.label}>
            <span class="DeskMail-number">{c.number}</span>
            <span class="DeskMail-small">{c.label}</span>
          </li>
        ))}
      </ul>
      {props.off ? null : (
        <form class="DeskMail-row DeskMail-find" method="post" action={props.find.action}>
          <div class="DeskMail-field DeskMail-grow">
            <label class="DeskMail-label" for="DeskMail-find">
              {props.find.label}
            </label>
            <input
              id="DeskMail-find"
              class="DeskMail-control"
              type="email"
              name="email"
              value={props.find.value}
              autocomplete="off"
            />
          </div>
          <button type="submit" class="Button">
            {props.find.button}
          </button>
        </form>
      )}
      <Notice notice={props.notice} />
      {props.person === undefined ? null : (
        <div class="DeskMail-person">
          <p class="DeskMail-email">{props.person.email}</p>
          <p class="DeskMail-small">{props.person.line}</p>
          <div class="DeskMail-actions">
            <form method="post" action={props.person.export.action}>
              <input type="hidden" name="id" value={props.person.id} />
              <button type="submit" class="Button">
                {props.person.export.label}
              </button>
            </form>
            {props.person.resume === undefined ? null : (
              <form method="post" action={props.person.resume.action}>
                <input type="hidden" name="id" value={props.person.id} />
                <button type="submit" class="Button">
                  {props.person.resume.label}
                </button>
              </form>
            )}
            <form method="post" action={props.person.delete.action}>
              <input type="hidden" name="id" value={props.person.id} />
              <button type="submit" class="Button DeskMail-danger">
                {props.person.delete.label}
              </button>
            </form>
          </div>
          <p class="DeskMail-small">{props.person.note}</p>
        </div>
      )}
      {props.ask === undefined ? null : (
        <form class="DeskMail-person" method="post" action={props.ask.action}>
          <input type="hidden" name="id" value={props.ask.id} />
          <input type="hidden" name="step" value="yes" />
          <p>{props.ask.text}</p>
          <div class="DeskMail-actions">
            <button type="submit" class="Button DeskMail-danger">
              {props.ask.yes}
            </button>
            <a class="DeskMail-cancel" href={props.ask.cancel.href}>
              {props.ask.cancel.label}
            </a>
          </div>
        </form>
      )}
      {props.off ? null : (
        <form method="post" action={props.exportList.action}>
          <button type="submit" class="Button">
            {props.exportList.label}
          </button>
        </form>
      )}
      <div class="DeskMail-sub">
        <h3 class="DeskMail-subtitle">{props.add.title}</h3>
        <p class="DeskMail-note">{props.add.note}</p>
        <Notice notice={props.add.notice} />
        {(props.add.lists ?? []).map((l) => (
          <div key={l.label}>
            <p class="DeskMail-small">{l.label}</p>
            <ul class="DeskMail-list">
              {l.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
        {props.off ? null : <MailAdd {...props.add.form} />}
      </div>
    </section>
  );
}

export function DeskMail(props: DeskMailProps): VNode {
  const off = props.unavailable !== undefined;
  return (
    <div class="DeskMail">
      {off ? (
        <p class="DeskMail-notice" data-alert="true" role="status">
          {props.unavailable}
        </p>
      ) : null}
      <Next {...props.next} off={off} />
      <section class="DeskMail-block">
        <Head title={props.write.title} note={props.write.note} />
        {off ? null : <MailComposer {...props.write.composer} />}
      </section>
      <Delivery {...props.delivery} />
      <Sends {...props.sends} />
      <Subscribers {...props.subscribers} off={off} />
    </div>
  );
}
