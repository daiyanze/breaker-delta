/** @jsxImportSource preact */
/**
 * The step before a desk action that changes public content is sent (#140:
 * "shows how it will look in public before it is submitted"): a heading,
 * a sentence on what will happen, then the public look itself, drawn by the
 * component the public page draws it with (a correction `Notice`, a verdict
 * `TicketStub`), in a frame; then a form that sends the action as previewed
 * (its fields carried hidden, so nothing typed is lost) with one solid
 * button, and a link back to change it.
 *
 * Styles: `DeskPreview.css`.
 */
import type { ComponentChildren, VNode } from "preact";
import { Button } from "../../primitives/index.ts";

export interface DeskPreviewProps {
  /** "How it will look in public". */
  title: string;
  /** What sending does, one sentence. */
  note?: string;
  /** The public look: the public page's own component with what was typed. */
  children: ComponentChildren;
  /** Where the form posts, and what it carries. */
  action: string;
  fields: readonly { name: string; value: string }[];
  /** The button that sends it: "Publish the correction". */
  button: string;
  /** Back to the form, to change it. */
  back: { href: string; label: string };
}

export function DeskPreview(props: DeskPreviewProps): VNode {
  return (
    <section class="DeskPreview" aria-labelledby="DeskPreview-title">
      <h2 class="DeskPreview-title" id="DeskPreview-title">
        {props.title}
      </h2>
      {props.note === undefined ? null : <p class="DeskPreview-note">{props.note}</p>}
      <div class="DeskPreview-look">{props.children}</div>
      <form class="DeskPreview-form" method="post" action={props.action}>
        {props.fields.map((f) => (
          <input key={f.name} type="hidden" name={f.name} value={f.value} />
        ))}
        <Button type="submit" variant="solid">
          {props.button}
        </Button>
        <a class="DeskPreview-back" href={props.back.href}>
          {props.back.label}
        </a>
      </form>
    </section>
  );
}
