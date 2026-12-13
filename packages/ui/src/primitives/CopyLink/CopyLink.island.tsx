/** @jsxImportSource preact */
/**
 * The Copy link button (#125; boards 03 and 04, `Button` README: "次要：…话题页的
 * Copy link"): a secondary `Button` that copies a page's address and then
 * reads "Copied". Given `text`, it copies that instead: the docs' code
 * blocks. An island for that click. When the browser refuses (no
 * clipboard on a page that is not https or localhost, or no permission) it
 * says so instead, and another click tries again.
 *
 * Until the island runs, a click does nothing; with scripting off the
 * stylesheet hides it (`CopyLink.css`). The result is also read out, from a
 * `role="status"` beside the button that is clipped to nothing. The button
 * holds all three texts in one place, the others hidden, so it keeps its
 * width when its text changes and nothing around it moves.
 *
 * It imports `island.ts` directly, not the runtime's index, so the renderer
 * never reaches its browser bundle.
 */
import { useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";
import { Button } from "../Button/Button.tsx";

/** What the last click did; `idle` before one. */
export type CopyState = "idle" | "copied" | "failed";

export interface CopyLinkProps {
  /** The path to copy, completed with the address the page is open at: "/topic/x". */
  path?: string;
  /**
   * Text to copy as it is, instead of an address: a code block's commands
   * (the docs site, ADR 0028 amendment of 2026-12-13).
   */
  text?: string;
  /** The button's text before a click, finished: "Copy link". */
  label: string;
  /** Its text after the address was copied: "Copied". */
  copied: string;
  /** Its text when the browser refused: "Not copied". */
  failed: string;
  /** What to start as (the catalog's `copied` and `failed` states); pages leave it out. */
  state?: CopyState;
}

/**
 * Copies `text`. Reading `navigator.clipboard` gives `undefined` on an
 * insecure page, and `writeText` rejects without permission: both are
 * `failed`.
 */
export async function copyText(
  text: string,
  clipboard: () => Pick<Clipboard, "writeText"> | undefined,
): Promise<"copied" | "failed"> {
  try {
    const board = clipboard();
    if (board === undefined) return "failed";
    await board.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

function CopyLink(props: CopyLinkProps) {
  const [state, setState] = useState<CopyState>(props.state ?? "idle");
  const texts = { idle: props.label, copied: props.copied, failed: props.failed };
  const copy = async () => {
    const value = props.text ?? new URL(props.path ?? "", location.href).href;
    setState(await copyText(value, () => navigator.clipboard));
  };
  return (
    <span class="CopyLink">
      <Button variant="secondary" onClick={copy}>
        <span class="CopyLink-texts">
          {(["idle", "copied", "failed"] as const).map((s) => (
            <span key={s} class={s === state ? "CopyLink-text" : "CopyLink-text CopyLink-other"}>
              {texts[s]}
            </span>
          ))}
        </span>
      </Button>
      <span class="CopyLink-status" role="status">
        {state === "idle" ? "" : texts[state]}
      </span>
    </span>
  );
}

export default island("CopyLink", CopyLink);
