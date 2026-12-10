/** @jsxImportSource preact */
/**
 * A field of a desk form (#140, board 24): its name above it, then the
 * control across the column, then a line of help. The Verdicts tab's reason
 * and outcome, the Topics tab's search and new name, the Corrections tab's
 * summary, action and note.
 *
 * - `text`, `search`: one line;
 * - `textarea`: a note, `rows` lines high;
 * - `select`: one of named options;
 * - `choice`: one of named options as radio buttons in a fieldset, each
 *   with its own name;
 * - `checks`: several named options, any number picked.
 *
 * It saves nothing: a page puts fields in its form. Styles: `DeskField.css`.
 */
import type { VNode } from "preact";

type Options = readonly { value: string; label: string }[];

export type DeskFieldControl =
  | { kind: "text" | "search"; name: string; value?: string; required?: boolean }
  /** A key or password: never drawn back, not autocompleted. */
  | { kind: "secret"; name: string }
  | { kind: "textarea"; name: string; value?: string; rows?: number; required?: boolean }
  | { kind: "select"; name: string; value?: string; options: Options }
  | { kind: "choice"; name: string; value?: string; options: Options }
  | {
      kind: "checks";
      name: string;
      options: readonly { value: string; label: string; lang?: string; checked?: boolean }[];
    };

export interface DeskFieldProps {
  /** The control's element id; a choice's options are `<id>-<n>`. */
  id: string;
  /** The field's name, finished text. */
  label: string;
  /** A line under the control, finished text. */
  help?: string;
  /** Marks the field as refused; `help` then says why. */
  invalid?: boolean;
  control: DeskFieldControl;
}

export function DeskField(props: DeskFieldProps): VNode {
  const { id, control } = props;
  const helpId = props.help === undefined ? null : `${id}-help`;
  const described = helpId === null ? {} : { "aria-describedby": helpId };
  const invalid = props.invalid === true ? { "aria-invalid": true as const } : {};
  const help =
    helpId === null ? null : (
      <p class="DeskField-help" id={helpId}>
        {props.help}
      </p>
    );
  if (control.kind === "choice" || control.kind === "checks") {
    const options =
      control.kind === "choice"
        ? control.options.map((o, k) => (
            <label key={o.value} class="DeskField-option">
              <input
                type="radio"
                id={`${id}-${k}`}
                name={control.name}
                value={o.value}
                checked={o.value === (control.value ?? control.options[0]?.value)}
                {...described}
              />
              <span>{o.label}</span>
            </label>
          ))
        : control.options.map((o, k) => (
            <label key={o.value} class="DeskField-option">
              <input
                type="checkbox"
                id={`${id}-${k}`}
                name={control.name}
                value={o.value}
                checked={o.checked === true}
                {...described}
              />
              <span {...(o.lang === undefined ? {} : { lang: o.lang })}>{o.label}</span>
            </label>
          ));
    return (
      <fieldset class="DeskField" id={id}>
        <legend class="DeskField-name">{props.label}</legend>
        <div class="DeskField-options">{options}</div>
        {help}
      </fieldset>
    );
  }
  let field: VNode;
  if (control.kind === "textarea") {
    field = (
      <textarea
        class="DeskField-control DeskField-area"
        id={id}
        name={control.name}
        rows={control.rows ?? 4}
        {...(control.required === true ? { required: true } : {})}
        {...described}
        {...invalid}
      >
        {control.value ?? ""}
      </textarea>
    );
  } else if (control.kind === "select") {
    field = (
      <select class="DeskField-control" id={id} name={control.name} {...described} {...invalid}>
        {control.options.map((o) => (
          <option key={o.value} value={o.value} selected={o.value === control.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  } else if (control.kind === "secret") {
    field = (
      <input
        class="DeskField-control"
        type="password"
        id={id}
        name={control.name}
        autocomplete="off"
        spellcheck={false}
        {...described}
        {...invalid}
      />
    );
  } else {
    const typed =
      control.kind === "search" ? { type: "search" as const } : { type: "text" as const };
    field = (
      <input
        class="DeskField-control"
        {...typed}
        id={id}
        name={control.name}
        value={control.value ?? ""}
        {...(control.required === true ? { required: true } : {})}
        {...described}
        {...invalid}
      />
    );
  }
  return (
    <div class="DeskField">
      <label class="DeskField-name" for={id}>
        {props.label}
      </label>
      {field}
      {help}
    </div>
  );
}
