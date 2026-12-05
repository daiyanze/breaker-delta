/** @jsxImportSource preact */
/**
 * The desk's row of tabs (#139, board 24), an island for switching tabs in
 * place. `DeskTabs.tsx` renders it above the panels it controls.
 *
 * Each tab is a link to the desk with that tab open, so without scripts a
 * click loads it from the server. With scripts a click (or an arrow key,
 * Home or End on the row) selects the tab in place: it shows that panel,
 * hides the others by their `hidden` attribute, and puts the tab's address
 * in the location bar so a reload keeps it. A click with a modifier key
 * opens the link as usual.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import type { VNode } from "preact";
import { useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";

export interface DeskTabLink {
  /** The tab's key, as `selected` names it. */
  id: string;
  /** The tab's name, finished text. */
  label: string;
  /** The desk with this tab open. */
  href: string;
  /** The element ids of the tab and of the panel it shows. */
  tabId: string;
  panelId: string;
}

export interface DeskTabsListProps {
  /** The row's accessible name, "Desk". */
  label: string;
  tabs: readonly DeskTabLink[];
  /** The open tab's `id`. */
  selected: string;
}

/** The tab a key moves to from `at` among `count`, or null for a key that moves nothing. */
export function moveTo(key: string, at: number, count: number): number | null {
  if (key === "ArrowRight") return (at + 1) % count;
  if (key === "ArrowLeft") return (at - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

function DeskTabs(props: DeskTabsListProps): VNode {
  const [selected, setSelected] = useState(props.selected);
  const pick = (tab: DeskTabLink, focus: boolean) => {
    setSelected(tab.id);
    for (const t of props.tabs) {
      const panel = document.getElementById(t.panelId);
      if (panel !== null) panel.hidden = t.id !== tab.id;
    }
    history.replaceState(history.state, "", tab.href);
    if (focus) document.getElementById(tab.tabId)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const at = props.tabs.findIndex((t) => t.id === selected);
    const next = moveTo(event.key, at, props.tabs.length);
    const tab = next === null ? undefined : props.tabs[next];
    if (tab === undefined) return;
    event.preventDefault();
    pick(tab, true);
  };
  return (
    <div class="DeskTabs-list" role="tablist" aria-label={props.label} onKeyDown={onKeyDown}>
      {props.tabs.map((t) => {
        const on = t.id === selected;
        return (
          <a
            key={t.id}
            class="DeskTabs-tab"
            role="tab"
            id={t.tabId}
            href={t.href}
            aria-selected={on ? "true" : "false"}
            aria-controls={t.panelId}
            tabindex={on ? 0 : -1}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              pick(t, false);
            }}
          >
            {t.label}
          </a>
        );
      })}
    </div>
  );
}

export default island("DeskTabs", DeskTabs);
