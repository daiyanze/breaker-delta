/** @jsxImportSource preact */
/**
 * One section of a page (issue #106, design system "版式"): a narrow left
 * rail with the italic section name, and a right column with the content.
 *
 * The front page's band is the one exception ("头版区例外：内容在左，索引在右",
 * #120): with `aside`, the content is on the left and the aside (the index)
 * in the right rail, and the section's name is read out but not shown, as
 * on boards 01 and 02.
 *
 * A `wide` band (the tide table, front page redesign 2026-12) has no rail:
 * the name and the note are a heading above, and the content takes the
 * page's whole width.
 *
 * A band may mark its name with `sun` ("栏目名高亮", #123) and end with one
 * link to more, under the note on desktop and after the content on phones
 * (boards 01 and 02). Its rail may hold the section's one illustration
 * (`art`, #130, #124). A section another page links into by a fixed
 * name (the about page's `#height`, `#who`, #132) gives that name as
 * `anchor`, the section's own id. The landing page's bands have no rule
 * above them, and every other one lies on a strip of `tint` with waves for
 * edges (`rule`, `tone`). Styles: `Band.css`.
 */
import type { ComponentChildren, VNode } from "preact";

export interface BandProps {
  /** Unique on the page; the section name's element id is `band-<id>`. */
  id: string;
  /**
   * The section's own element id, for a link from elsewhere that names it
   * (`/about#who`, #132); left out, the section has none.
   */
  anchor?: string;
  /** The section name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  /** More of the rail under the note: a link, an illustration (the fading notices' sunset). */
  rail?: ComponentChildren;
  /**
   * The section's one illustration: under the heading on desktop, and
   * under the `link` when there is one (board 01); at the heading's right on
   * phones (design system "版式", boards 02 and 08).
   */
  art?: ComponentChildren;
  /** The front page's right rail (the newspaper box); the name is then not shown. */
  aside?: ComponentChildren;
  /**
   * With `aside`, the front page's third part (the index): under the aside
   * in the right rail from `TWO_COLUMNS_FROM`, and a column of its own on
   * the left from `THREE_COLUMNS_FROM`. On phones it comes last.
   */
  start?: ComponentChildren;
  /**
   * No rail: the name and note above, the content across the whole width.
   * Not with `aside`, `art` or `link`, which are laid out for a rail.
   */
  wide?: boolean;
  /**
   * The name on a `sun` highlight: "look here" (design system, colours).
   * One band on a page at most.
   */
  highlight?: boolean;
  /**
   * One link to where the section goes on ("Open the track record"): under
   * the note on desktop, after the content on phones. Unlike `rail`, it
   * moves below the content on phones (board 02).
   */
  link?: { href: string; text: string };
  /**
   * `false`: no rule above the band (the landing page, owner, 2026-12-12:
   * its sections are told apart by space and by `tone`, not by rules).
   */
  rule?: false;
  /**
   * `sea`: the band on a `tint` strip as wide as the window, with a wave
   * for its top and bottom edge and no rule (the landing page). The strip
   * then holds the page's column itself (`page`), so the page gives it the
   * window's full width.
   */
  tone?: "sea";
  children?: ComponentChildren;
}

export function Band(props: BandProps): VNode {
  const headingId = `band-${props.id}`;
  const front = props.aside !== undefined;
  const { link } = props;
  const heading = (
    <>
      <h2 id={headingId} class="Band-name">
        {props.highlight === true ? <span class="Band-mark">{props.name}</span> : props.name}
      </h2>
      {props.note === undefined ? null : <p class="Band-note">{props.note}</p>}
      {props.rail}
    </>
  );
  const sea = props.tone === "sea";
  const band = (
    <section
      class="Band"
      id={props.anchor}
      data-variant={front ? "front" : props.wide === true ? "wide" : undefined}
      data-rule={sea || props.rule === false ? "none" : undefined}
      aria-labelledby={headingId}
      {...(link === undefined ? {} : { "data-link": "" })}
    >
      {props.art === undefined ? (
        <div class="Band-rail">{heading}</div>
      ) : (
        <div class="Band-rail" data-art="">
          <div class="Band-heading">{heading}</div>
          {props.art}
        </div>
      )}
      <div class="Band-body">{props.children}</div>
      {front ? <div class="Band-aside">{props.aside}</div> : null}
      {front && props.start !== undefined ? <div class="Band-start">{props.start}</div> : null}
      {link === undefined ? null : (
        <a class="Band-link" href={link.href}>
          {link.text}
        </a>
      )}
    </section>
  );
  return sea ? (
    <div class="Band-sea">
      <div class="page">{band}</div>
    </div>
  ) : (
    band
  );
}
