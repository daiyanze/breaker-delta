/** @jsxImportSource preact */
/**
 * The search page's header (#142, boards 26 to 28): a form whose large
 * search box is the header itself, the label above it as the page's one
 * `h1`, the sentence that says how much matched, and the filters, each
 * section with its count. The form is a plain GET to the page's own
 * address, so a result page is a URL that can be shared and every search is
 * a page load; no script.
 *
 * The form is in a `<search>` landmark. The sentence is a status
 * (`role="status"`), as board 26's `aria-live`. What tells a screen reader the new count after a search is the page's
 * title, which the page sets from the same counts (`apps/web`'s search
 * page). Styles: `SearchBox.css`.
 */
import type { VNode } from "preact";
import { useId } from "preact/hooks";
import { Button } from "../../primitives/Button/Button.tsx";
import { Filters, type FiltersProps } from "../../primitives/Filters/Filters.tsx";

export interface SearchBoxProps {
  /** Where the form goes: the search page in the page's language. */
  action: string;
  /** The box's label, the page's heading: "Search headlines, summaries and source names". */
  label: string;
  /** The query, as the reader typed it; empty on a page with no search yet. */
  query: string;
  /** The button's text: "Search". */
  button: string;
  /** How much matched, finished text; left out with no query or no result. */
  summary?: string;
  /** One filter per section, each with its count; left out with no result. */
  filters?: FiltersProps;
}

export function SearchBox(props: SearchBoxProps): VNode {
  const field = `search-q-${useId()}`;
  return (
    <div class="SearchBox">
      <search class="SearchBox-search">
        <form class="SearchBox-form" action={props.action} method="get">
          <h1 class="SearchBox-label">
            <label for={field}>{props.label}</label>
          </h1>
          <input
            id={field}
            class="SearchBox-field"
            type="search"
            name="q"
            value={props.query}
            autocomplete="off"
          />
          <Button type="submit" variant="solid">
            {props.button}
          </Button>
        </form>
      </search>
      {props.summary === undefined ? null : (
        <p class="SearchBox-summary" role="status">
          {props.summary}
        </p>
      )}
      {props.filters === undefined ? null : <Filters {...props.filters} />}
    </div>
  );
}
