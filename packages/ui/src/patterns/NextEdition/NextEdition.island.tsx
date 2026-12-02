/** @jsxImportSource preact */
/**
 * The next edition on the newsstand (#116, boards 01 and 02): a tied bundle
 * on desktop, a dashed ghost paper on phones (`NextEdition.css`), with the
 * time of the next run and a countdown to it. Not a link: it is not out yet.
 *
 * An island for the countdown alone. The page names the time; the words
 * until then depend on the reader's clock, so the server leaves them out:
 * with JavaScript off the time stands by itself, and a stored page is never
 * out of date. `now` fixes the clock, for the catalog.
 *
 * It imports `island.ts` directly, so the renderer never reaches its bundle.
 */
import { useEffect, useState } from "preact/hooks";
import { island } from "../../runtime/island.ts";
import { type CountdownTexts, countdown, untilChange } from "./countdown.ts";

export interface NextEditionProps extends CountdownTexts {
  /** What it is, "Next edition:"; read out, not shown. */
  name: string;
  /** When the next run starts, an instant with its offset. */
  at: string;
  /** The same as the site's local time, "15:00". */
  time: string;
  /** The clock to count from, an instant: the catalog's. Pages leave it out. */
  now?: string;
}

function NextEdition(props: NextEditionProps) {
  const at = Date.parse(props.at);
  const fixed = props.now === undefined ? null : Date.parse(props.now);
  const [now, setNow] = useState<number | null>(fixed);
  useEffect(() => {
    if (fixed !== null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const clock = Date.now();
      setNow(clock);
      const wait = untilChange(at, clock);
      if (wait !== null) timer = setTimeout(tick, wait);
    };
    tick();
    return () => clearTimeout(timer);
  }, [at, fixed]);
  return (
    <div class="NextEdition">
      <svg class="NextEdition-bundle" aria-hidden="true">
        <line class="NextEdition-fold" x1="0" x2="100%" y1="5" y2="5" />
        <line class="NextEdition-fold" x1="0" x2="100%" y1="12" y2="12" />
        <line class="NextEdition-fold" x1="0" x2="100%" y1="35" y2="35" />
        <line class="NextEdition-string" x1="0" x2="100%" y1="50%" y2="50%" />
        <line class="NextEdition-string NextEdition-upright" x1="100%" x2="100%" y1="0" y2="100%" />
      </svg>
      <p class="NextEdition-label">
        <span class="NextEdition-name">{props.name} </span>
        <time class="NextEdition-time" dateTime={props.at}>
          {props.time}
        </time>
        {now === null ? null : <span class="NextEdition-in"> {countdown(at, now, props)}</span>}
      </p>
    </div>
  );
}

export default island("NextEdition", NextEdition);
