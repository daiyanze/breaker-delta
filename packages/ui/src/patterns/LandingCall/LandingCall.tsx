/** @jsxImportSource preact */
/**
 * The body of a landing page section that ends in one action
 * (`design/landing/LandingEn.dc.html`, "Were we right?" and "Run your own";
 * ADR 0026; #486): an optional large statement, a sentence, an optional
 * command shown as code, and an outlined button. The page puts it in a
 * `Band`. Server-rendered. Styles: `LandingCall.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";

export interface LandingCallProps {
  /** A large line before the sentence ("Every call is checked fourteen days later."). */
  statement?: string;
  text: string;
  /** A command to copy, shown as code ("bun install && bun run local"). */
  command?: string;
  /**
   * The command's name, read out for its box, which scrolls sideways and so
   * takes keyboard focus ("Command to run"). Given with `command`.
   */
  commandLabel?: string;
  link: { href: string; label: string };
}

export function LandingCall(props: LandingCallProps): VNode {
  return (
    <div class="LandingCall">
      {props.statement === undefined ? null : (
        <p class="LandingCall-statement">{props.statement}</p>
      )}
      <p class="LandingCall-text">{props.text}</p>
      {props.command === undefined ? null : (
        <section class="LandingCall-command" tabindex={0} aria-label={props.commandLabel}>
          <pre class="LandingCall-code">
            <code>{props.command}</code>
          </pre>
        </section>
      )}
      <Button href={props.link.href}>{props.link.label}</Button>
    </div>
  );
}
