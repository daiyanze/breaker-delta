/** @jsxImportSource preact */
/**
 * The drawer's Close button (#117), an island for what a `<details>` lacks:
 * a button inside it that closes it, and Escape. Either way the focus goes
 * back to the pile it opened from, so the keyboard is never left in a closed
 * drawer. Escape counts with the focus in the drawer, on the pile or on
 * nothing; with the focus elsewhere on the page (a menu) it is not the
 * drawer's.
 *
 * With scripting off the button could do nothing, so it is not shown
 * (`BackIssues.css`); the pile closes the drawer.
 *
 * It imports `island.ts` directly, so the renderer never reaches its bundle.
 */
import { useEffect, useRef } from "preact/hooks";
import { Button } from "../../primitives/Button/Button.tsx";
import { island } from "../../runtime/island.ts";

/** The part of the `<details>` element that closing needs. */
export interface Drawer {
  open: boolean;
  contains(other: unknown): boolean;
  querySelector(selector: "summary"): { focus(): void } | null;
}

/** Close the drawer and give the focus to its pile. */
export function closeDrawer(drawer: Drawer): void {
  drawer.open = false;
  drawer.querySelector("summary")?.focus();
}

/** Escape with the focus on `focused` (`body` when on nothing): whether it closed the drawer. */
export function escapeDrawer(drawer: Drawer, focused: unknown, body: unknown): boolean {
  const nowhere = focused === null || focused === body;
  if (!drawer.open || !(nowhere || drawer.contains(focused))) return false;
  closeDrawer(drawer);
  return true;
}

function BackIssues(props: { label: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const drawer = () => (ref.current?.closest("details") ?? null) as Drawer | null;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const at = drawer();
      if (event.key !== "Escape" || at === null) return;
      escapeDrawer(at, document.activeElement, document.body);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const close = () => {
    const at = drawer();
    if (at !== null) closeDrawer(at);
  };
  return (
    <span class="BackIssues-close" ref={ref}>
      <Button variant="secondary" onClick={close}>
        {props.label}
      </Button>
    </span>
  );
}

export default island("BackIssues", BackIssues);
