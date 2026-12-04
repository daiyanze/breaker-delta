/** @jsxImportSource preact */
/**
 * The empty state (#137, `design/system/components/EmptyState`, boards 17
 * to 19): one paragraph in the content area where a page has nothing to
 * show yet: an italic title that says what is missing, a sentence that says
 * when it will arrive, and at most one button for what can be done now. The
 * props hold one action at most, so a second button cannot be passed. The
 * page passes finished text and a ready href. Styles: `EmptyState.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";

export interface EmptyStateProps {
  /** What is missing, as a short sentence: "No waves yet." An `h2`. */
  title: string;
  /** When it will arrive and why it is not here yet. */
  text: string;
  /** The one thing a reader can do now, a link; left out when there is nothing to do. */
  action?: { href: string; label: string };
}

export function EmptyState(props: EmptyStateProps): VNode {
  return (
    <section class="EmptyState">
      <h2 class="EmptyState-title">{props.title}</h2>
      <p class="EmptyState-text">{props.text}</p>
      {props.action === undefined ? null : (
        <Button href={props.action.href}>{props.action.label}</Button>
      )}
    </section>
  );
}
