/** @jsxImportSource preact */
/**
 * "Who does what?" on the about page (#132, boards 09 and 10), the one place
 * the site sets what a model wrote beside what code decided (design system
 * README, page list: "「模型写了什么、代码决定了什么」的对照在这里"). A band
 * whose content is one framed box of two columns: the model's list, then
 * the code's on `tint`, side by side from the two-column breakpoint and
 * one under the other on phones. Each side has a heading, a list and an
 * optional line under it. The page passes every word. Styles:
 * `WhoDoesWhat.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface WhoSide {
  /** "A model wrote". */
  title: string;
  /** What it did, one item each. */
  items: readonly string[];
  /** A line under the list. */
  note?: string;
}

export interface WhoDoesWhatProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's own id, for links into it (`/about#who`). */
  anchor?: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  /** What the model wrote. */
  model: WhoSide;
  /** What code decided. */
  code: WhoSide;
}

function Side(props: { side: WhoSide; who: "model" | "code" }): VNode {
  const { side } = props;
  return (
    <div class="WhoDoesWhat-side" data-who={props.who}>
      <h3 class="WhoDoesWhat-title">{side.title}</h3>
      <ul class="WhoDoesWhat-list">
        {side.items.map((item, i) => (
          // Two items may read the same; the list never reorders.
          <li key={i} class="WhoDoesWhat-item">
            {item}
          </li>
        ))}
      </ul>
      {side.note === undefined ? null : <p class="WhoDoesWhat-note">{side.note}</p>}
    </div>
  );
}

export function WhoDoesWhat(props: WhoDoesWhatProps): VNode {
  return (
    <Band
      id={props.id}
      {...(props.anchor === undefined ? {} : { anchor: props.anchor })}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
    >
      <div class="WhoDoesWhat">
        <Side side={props.model} who="model" />
        <Side side={props.code} who="code" />
      </div>
    </Band>
  );
}
