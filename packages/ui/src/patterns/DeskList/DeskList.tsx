/** @jsxImportSource preact */
/**
 * A list on the desk (#140, board 24): the summary providers in the order
 * they are tried, the topics a search found, a topic's recent corrections,
 * the scan log. Each item may have, on its left, a time (the scan's
 * `HH:MM`) or a number (a provider's place); then its title, a framed badge
 * ("Done", "Working"), lines in small type, and links that go to an action
 * (Button links, `default` or `secondary`).
 *
 * Text is finished, in the page's language, except an item's `lang` names
 * the title's own language (a topic's title may be in another). Styles:
 * `DeskList.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/index.ts";

export interface DeskListItem {
  id: string;
  /** On the left: a time or a place, short. */
  lead?: string;
  title?: string;
  /** The title's own language, when it is not the page's. */
  lang?: string;
  /** A short word in a frame after the title. */
  badge?: string;
  /** Lines in small type under the title. */
  lines?: readonly string[];
  /** Actions, each a link. */
  actions?: readonly { href: string; label: string }[];
}

export interface DeskListProps {
  /** The list's accessible name, when the panel has more than one list. */
  label?: string;
  /** A numbered list (`ol`): the providers, tried in this order. */
  ordered?: boolean;
  items: readonly DeskListItem[];
}

export function DeskList(props: DeskListProps): VNode {
  const items = props.items.map((item) => (
    <li key={item.id} class="DeskList-item">
      {item.lead === undefined ? null : <span class="DeskList-lead">{item.lead}</span>}
      <div class="DeskList-body">
        {item.title === undefined && item.badge === undefined ? null : (
          <p class="DeskList-head">
            {item.title === undefined ? null : (
              <span
                class="DeskList-title"
                {...(item.lang === undefined ? {} : { lang: item.lang })}
              >
                {item.title}
              </span>
            )}
            {item.badge === undefined ? null : <span class="DeskList-badge">{item.badge}</span>}
          </p>
        )}
        {(item.lines ?? []).map((line, k) => (
          <p key={k} class="DeskList-line">
            {line}
          </p>
        ))}
        {item.actions === undefined || item.actions.length === 0 ? null : (
          <p class="DeskList-actions">
            {item.actions.map((a) => (
              <Button key={a.href} href={a.href} variant="secondary">
                {a.label}
              </Button>
            ))}
          </p>
        )}
      </div>
    </li>
  ));
  const label = props.label === undefined ? {} : { "aria-label": props.label };
  return props.ordered === true ? (
    <ol class="DeskList" {...label}>
      {items}
    </ol>
  ) : (
    <ul class="DeskList" {...label}>
      {items}
    </ul>
  );
}
