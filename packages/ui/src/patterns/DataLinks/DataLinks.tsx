/** @jsxImportSource preact */
/**
 * "Take the data" on the about page (#132, boards 09 and 10): a band whose
 * content is a grid of the ways to have the site's data without the site,
 * each a title and a line. An item with an href is a link; one without
 * (the daily email, whose form is the footer's) is text. The page passes
 * every word and href, and leaves out what the site does not offer.
 * Styles: `DataLinks.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface DataLink {
  /** "Atom feed". */
  title: string;
  /** What it holds. */
  text: string;
  /** Where it is; left out for an item that is not a link. */
  href?: string;
}

export interface DataLinksProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's own id, for links into it (`/about#open`). */
  anchor?: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  /** The items, in order. */
  items: readonly DataLink[];
}

export function DataLinks(props: DataLinksProps): VNode {
  return (
    <Band
      id={props.id}
      {...(props.anchor === undefined ? {} : { anchor: props.anchor })}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
    >
      <ul class="DataLinks">
        {props.items.map((item) => {
          const inside = (
            <>
              <span class="DataLinks-title">{item.title}</span>
              <span class="DataLinks-text">{item.text}</span>
            </>
          );
          return (
            <li key={item.title} class="DataLinks-cell">
              {item.href === undefined ? (
                <div class="DataLinks-item">{inside}</div>
              ) : (
                <a class="DataLinks-item" href={item.href}>
                  {inside}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </Band>
  );
}
