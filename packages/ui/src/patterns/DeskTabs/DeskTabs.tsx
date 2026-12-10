/** @jsxImportSource preact */
/**
 * The desk's tabs and their panels (#139, board 24;
 * `design/system/components/DeskTabs`): a row of tabs under a heavy rule,
 * the open one `ink` with `paper` text, and under it one panel per tab, the
 * others `hidden`. A panel starts with its title and, where it has one, a
 * sentence beside it; the page passes what follows. The row is the island
 * (`DeskTabs.island.tsx`); the panels are drawn here, on the server.
 * Styles: `DeskTabs.css`.
 */
import type { VNode } from "preact";
import DeskTabsList from "./DeskTabs.island.tsx";

export { type DeskTabLink, type DeskTabsListProps, moveTo } from "./DeskTabs.island.tsx";

export interface DeskTab {
  /** The tab's key: part of its element ids, and what `selected` names. */
  id: string;
  /** The tab's name, finished text. */
  label: string;
  /** The desk with this tab open: where the tab goes without scripts. */
  href: string;
  /** The panel's heading, its `h1`. */
  title: string;
  /** The sentence beside the heading. */
  note?: string;
  /** What the panel holds under its heading. */
  content?: VNode;
  /** The panel is the wider measure (`DESK_MAIL.measure`): the Mail tab's form and preview side by side (#156). */
  wide?: boolean;
}

export interface DeskTabsProps {
  /** The row's accessible name, "Desk". */
  label: string;
  tabs: readonly DeskTab[];
  /** The open tab's `id`; the first tab when it names none of them. */
  selected: string;
}

const tabId = (id: string) => `DeskTabs-tab-${id}`;
const panelId = (id: string) => `DeskTabs-panel-${id}`;

export function DeskTabs(props: DeskTabsProps): VNode {
  const selected = props.tabs.some((t) => t.id === props.selected)
    ? props.selected
    : (props.tabs[0]?.id ?? "");
  return (
    <div class="DeskTabs">
      <DeskTabsList
        label={props.label}
        selected={selected}
        tabs={props.tabs.map((t) => ({
          id: t.id,
          label: t.label,
          href: t.href,
          tabId: tabId(t.id),
          panelId: panelId(t.id),
        }))}
      />
      {props.tabs.map((t) => (
        <section
          key={t.id}
          class={t.wide === true ? "DeskTabs-panel DeskTabs-wide" : "DeskTabs-panel"}
          role="tabpanel"
          id={panelId(t.id)}
          aria-labelledby={tabId(t.id)}
          hidden={t.id !== selected}
        >
          <div class="DeskTabs-head">
            <h1 class="DeskTabs-title">{t.title}</h1>
            {t.note === undefined ? null : <p class="DeskTabs-note">{t.note}</p>}
          </div>
          {t.content ?? null}
        </section>
      ))}
    </div>
  );
}
