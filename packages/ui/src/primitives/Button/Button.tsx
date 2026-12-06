/** @jsxImportSource preact */
/**
 * The one button shape of the site (`design/system/components/Button`,
 * #112): square, outlined, inverted on hover. Three variants: `default`
 * (a 2px outline), `solid` (the page's one main action) and `secondary`
 * (a 1px outline in small type, for the masthead's tools and Copy link),
 * written as `data-variant` beside the class `Button`.
 *
 * With `href` it is a link, for an action that goes to another page; without
 * it a `<button>`, `type="button"` unless it submits a form. Its text says
 * what happens ("Read all 214 echoes"), in the page's language: the page
 * passes finished text. `onClick` is for an island that builds on it
 * (`CopyLink`, #125). `disabled` shows an action that cannot be taken now,
 * in `ink-2` (#152, board 45). Styles: `Button.css`.
 */
import type { ComponentChildren, VNode } from "preact";

export type ButtonVariant = "default" | "solid" | "secondary";

interface ButtonCommon {
  variant?: ButtonVariant;
  /** What the button shows: its text, and an icon (`.Button-icon`) before it if any. */
  children: ComponentChildren;
}

export type ButtonProps = ButtonCommon &
  (
    | {
        href: string;
        /** Saves what the link points to under this file name, instead of opening it. */
        download?: string;
        type?: never;
        onClick?: never;
      }
    | {
        href?: never;
        download?: never;
        type?: "button" | "submit";
        onClick?: () => void;
        /** Shown but not pressable, in `ink-2`, whatever the variant (#152: sign-in paused). */
        disabled?: boolean;
        /** A submit button's field, sent with its form: which of a form's buttons was pressed (#140). */
        name?: string;
        value?: string;
        /** A submit button that sends its form somewhere else than the form's action (#156). */
        formAction?: string;
      }
  );

export function Button(props: ButtonProps): VNode {
  const variant =
    props.variant === undefined || props.variant === "default"
      ? {}
      : { "data-variant": props.variant };
  if (props.href !== undefined) {
    return (
      <a
        class="Button"
        href={props.href}
        {...(props.download === undefined ? {} : { download: props.download })}
        {...variant}
      >
        {props.children}
      </a>
    );
  }
  return (
    <button
      type={props.type ?? "button"}
      class="Button"
      {...variant}
      {...(props.disabled === true ? { disabled: true } : {})}
      {...(props.name === undefined ? {} : { name: props.name })}
      {...(props.value === undefined ? {} : { value: props.value })}
      {...(props.formAction === undefined ? {} : { formAction: props.formAction })}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}
