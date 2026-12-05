/** @jsxImportSource preact */
/**
 * "What counts as independent?" on the about page (#132, boards 09 and
 * 10): a band whose content is a paragraph, the two roles a source group
 * plays (where stories start, where they spread), each with its square,
 * filled for the first and outlined for the second as the sources page
 * draws them, and the rule. The band's one link goes to the sources page.
 * The page passes every word and the link's href. Styles:
 * `IndependentSources.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface SourceRole {
  /** "Origin." */
  name: string;
  /** Where these sources are. */
  text: string;
  /** Where stories start (a filled square) or where they spread (an outline). */
  kind: "origin" | "pickup";
}

export interface IndependentSourcesProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** The first paragraph: why many outlets can be one voice. */
  text: string;
  /** The roles, origin first. */
  roles: readonly SourceRole[];
  /** The paragraph after them: what a wave needs. */
  rule: string;
  /** The band's link: every source the site reads. */
  link: { href: string; text: string };
}

export function IndependentSources(props: IndependentSourcesProps): VNode {
  return (
    <Band id={props.id} name={props.name} link={props.link}>
      <div class="IndependentSources">
        <p class="IndependentSources-text">{props.text}</p>
        <ul class="IndependentSources-roles">
          {props.roles.map((r) => (
            <li key={r.kind} class="IndependentSources-role">
              <span class="IndependentSources-swatch" data-kind={r.kind} aria-hidden="true" />
              <span>
                <strong>{r.name}</strong> {r.text}
              </span>
            </li>
          ))}
        </ul>
        <p class="IndependentSources-text">{props.rule}</p>
      </div>
    </Band>
  );
}
