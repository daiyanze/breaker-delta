/** @jsxImportSource preact */
/**
 * The page header of the list pages (#133;
 * `design/system/components/PageHero`, boards 11 to 16): a large title, a
 * paragraph of explanation and, where the page has them, a row of filters.
 * Each filter is a link to its own URL that the page passes in ready; the
 * header builds no URL and runs no script. Styles: `PageHero.css`.
 */
import type { VNode } from "preact";
import { Filters, type FiltersProps } from "../../primitives/Filters/Filters.tsx";

export interface PageHeroProps {
  /** The page's heading, its one `h1`: a sentence or a question. */
  title: string;
  /** The explanation beside it. */
  text: string;
  /** The filters under both; left out on a page that has none (boards 15 and 16). */
  filters?: FiltersProps;
}

export function PageHero(props: PageHeroProps): VNode {
  return (
    <div class="PageHero">
      <div class="PageHero-head">
        <h1 class="PageHero-title">{props.title}</h1>
        <p class="PageHero-text">{props.text}</p>
      </div>
      {props.filters === undefined ? null : <Filters {...props.filters} />}
    </div>
  );
}
