/** @jsxImportSource preact */
/**
 * One settings row of the desk's Settings tab (#140, board 24,
 * `design/system/components/DeskTabs`): the setting's name on the left, its
 * unit and controls on the right, on one line whose content is 44px
 * (`control-min-height`), so the rows of a group share that height. What
 * the setting does (`help`) follows under the line, never inside it.
 *
 * The controls: a number, a select of named options, a switch (a checkbox:
 * checked is on), or checks each with its own name. A
 * row with one number or select names it with a `<label>`; a row with more,
 * or with a switch, names each control by the row's name and its unit
 * (`aria-labelledby`), so every control has a name. A row may also show a
 * value that cannot change (`fixed`: "English, the reference").
 *
 * It saves nothing: a page puts rows in its form. Styles: `DeskRow.css`.
 */
import type { VNode } from "preact";

export type DeskRowControl =
  | {
      kind: "number";
      name: string;
      value: number | string;
      min?: number;
      max?: number;
      step?: number | "any";
      /** Marks the field as refused (the page says why in the row's `help`). */
      invalid?: boolean;
    }
  | {
      kind: "select";
      name: string;
      value: string;
      options: readonly { value: string; label: string }[];
    }
  | {
      kind: "switch";
      name: string;
      checked: boolean;
      value?: string;
      /** Words beside the box ("On"), finished text; the row's name still names it. */
      text?: string;
    }
  | {
      /** A short text value (an ID), with its own label before the field (#155). */
      kind: "text";
      name: string;
      value: string;
      /** The field's label, finished text: "Website ID". */
      label: string;
      invalid?: boolean;
    }
  | {
      kind: "checks";
      name: string;
      options: readonly { value: string; label: string; checked: boolean }[];
    };

export interface DeskRowProps {
  /** The row's key: its controls' ids start with it. */
  id: string;
  /** The setting's name, finished text: "Scan every". */
  label: string;
  /** What the number counts, after the name: "minutes". */
  unit?: string;
  /** A value shown that cannot change, before the controls. */
  fixed?: string;
  /** What the setting does, or why the value was refused; under the line. */
  help?: string;
  controls: readonly DeskRowControl[];
}

function Control(props: {
  control: DeskRowControl;
  id: string;
  labelledBy: string | null;
  describedBy: string | null;
}): VNode {
  const { control, id } = props;
  const named = props.labelledBy === null ? {} : { "aria-labelledby": props.labelledBy };
  const described = props.describedBy === null ? {} : { "aria-describedby": props.describedBy };
  switch (control.kind) {
    case "number":
      return (
        <input
          class="DeskRow-number"
          type="number"
          id={id}
          name={control.name}
          value={String(control.value)}
          inputMode="decimal"
          {...(control.min === undefined ? {} : { min: control.min })}
          {...(control.max === undefined ? {} : { max: control.max })}
          {...(control.step === undefined ? {} : { step: control.step })}
          {...(control.invalid === true ? { "aria-invalid": true as const } : {})}
          {...named}
          {...described}
        />
      );
    case "select":
      return (
        <select class="DeskRow-select" id={id} name={control.name} {...named} {...described}>
          {control.options.map((o) => (
            <option key={o.value} value={o.value} selected={o.value === control.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "switch":
      return (
        <label class="DeskRow-switch">
          <input
            type="checkbox"
            id={id}
            name={control.name}
            value={control.value ?? "on"}
            checked={control.checked}
            {...named}
            {...described}
          />
          {control.text === undefined ? null : <span>{control.text}</span>}
        </label>
      );
    case "text":
      return (
        <label class="DeskRow-field">
          <span>{control.label}</span>
          <input
            class="DeskRow-text"
            type="text"
            id={id}
            name={control.name}
            value={control.value}
            autocomplete="off"
            spellcheck={false}
            {...(control.invalid === true ? { "aria-invalid": true as const } : {})}
            {...described}
          />
        </label>
      );
    case "checks":
      return (
        <span class="DeskRow-checks">
          {control.options.map((o) => (
            <label key={o.value} class="DeskRow-check">
              <input
                type="checkbox"
                name={control.name}
                value={o.value}
                checked={o.checked}
                {...described}
              />
              {o.label}
            </label>
          ))}
        </span>
      );
  }
}

export function DeskRow(props: DeskRowProps): VNode {
  const { id, controls } = props;
  const nameId = `${id}-name`;
  const unitId = `${id}-unit`;
  const helpId = props.help === undefined ? null : `${id}-help`;
  const only = controls.length === 1 ? controls[0] : undefined;
  // One number or select: a label names it. Otherwise the row's name does.
  const labelled = only !== undefined && (only.kind === "number" || only.kind === "select");
  const by = [nameId, ...(props.unit === undefined ? [] : [unitId])].join(" ");
  return (
    <div class="DeskRow">
      <div class="DeskRow-line">
        {labelled ? (
          <label class="DeskRow-name" id={nameId} for={`${id}-0`}>
            {props.label}
          </label>
        ) : (
          <span class="DeskRow-name" id={nameId}>
            {props.label}
          </span>
        )}
        <span class="DeskRow-end">
          {props.fixed === undefined ? null : <span class="DeskRow-fixed">{props.fixed}</span>}
          {controls.map((control, k) => (
            <Control
              key={k}
              control={control}
              id={`${id}-${k}`}
              labelledBy={
                labelled || control.kind === "checks" || control.kind === "text" ? null : by
              }
              describedBy={helpId}
            />
          ))}
          {props.unit === undefined ? null : (
            <span class="DeskRow-unit" id={unitId}>
              {props.unit}
            </span>
          )}
        </span>
      </div>
      {helpId === null ? null : (
        <p class="DeskRow-help" id={helpId}>
          {props.help}
        </p>
      )}
    </div>
  );
}
