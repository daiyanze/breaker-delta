/** @jsxImportSource preact */
/**
 * One settings row of the desk (#139; `design/system/components/DeskTabs`,
 * board 24): the setting's name on the left and its control, a select, on
 * the right, on one line of 44px (#140: rows of a group share that content
 * height), and under that line what it means. Each option carries its own
 * help line, shown under the line; an island so that the line follows the option picked
 * before anything is saved. Without scripts the help of the option the
 * page chose stays.
 *
 * It saves nothing itself: the row holds no form. A page that saves the
 * setting puts the row in its form and names the field.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import type { VNode } from "preact";
import { useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";

export interface DeskSettingOption {
  /** What the select holds when the option is picked. */
  value: string;
  /** The option's name, finished text. */
  label: string;
  /** The help line shown while the option is picked, finished text. */
  help: string;
}

export interface DeskSettingProps {
  /** The select's element id; the help line's is `<id>-help`. */
  id: string;
  /** The setting's name, the select's label: "Who can open the desk". */
  label: string;
  /** A sentence about the setting that stays whatever is picked. */
  note?: string;
  options: readonly DeskSettingOption[];
  /** The `value` picked when the page is drawn. */
  value: string;
  /** The form field's name, when the row is in a form. */
  name?: string;
}

function DeskSetting(props: DeskSettingProps): VNode {
  const [value, setValue] = useState(props.value);
  const picked = props.options.find((o) => o.value === value) ?? props.options[0];
  const helpId = `${props.id}-help`;
  return (
    <div class="DeskSetting">
      <div class="DeskSetting-line">
        <label class="DeskSetting-name" for={props.id}>
          {props.label}
        </label>
        <select
          class="DeskSetting-select"
          id={props.id}
          {...(props.name === undefined ? {} : { name: props.name })}
          aria-describedby={helpId}
          onChange={(event) => setValue(event.currentTarget.value)}
        >
          {props.options.map((o) => (
            <option key={o.value} value={o.value} selected={o.value === picked?.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {props.note === undefined ? null : <p class="DeskSetting-note">{props.note}</p>}
      <p class="DeskSetting-help" id={helpId} aria-live="polite">
        {picked?.help ?? ""}
      </p>
    </div>
  );
}

export default island("DeskSetting", DeskSetting);
