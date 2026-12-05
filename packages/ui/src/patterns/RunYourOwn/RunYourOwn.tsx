/** @jsxImportSource preact */
/**
 * "Run your own" on the about page (#132, boards 09 and 10): a band whose
 * content is the ways to run the same code, each a heading, a sentence, an
 * optional command and a link, side by side from the two-column breakpoint
 * and one under the other on phones. The band's own link opens the
 * repository. The page passes every word, command and href. Styles:
 * `RunYourOwn.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface RunWay {
  /** "On your machine". */
  title: string;
  /** What it needs and gives. */
  text: string;
  /** A command to start it, shown as code; left out when there is none to show. */
  command?: string;
  /** Where to read more. */
  link: { href: string; text: string };
}

export interface RunYourOwnProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's own id, for links into it (`/about#own`). */
  anchor?: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name. */
  note?: string;
  /** The band's link: the repository. */
  link: { href: string; text: string };
  /** The ways to run it, in order. */
  ways: readonly RunWay[];
}

export function RunYourOwn(props: RunYourOwnProps): VNode {
  return (
    <Band
      id={props.id}
      {...(props.anchor === undefined ? {} : { anchor: props.anchor })}
      name={props.name}
      {...(props.note === undefined ? {} : { note: props.note })}
      link={props.link}
    >
      <div class="RunYourOwn">
        {props.ways.map((w) => (
          <div key={w.title} class="RunYourOwn-way">
            <h3 class="RunYourOwn-title">{w.title}</h3>
            <p class="RunYourOwn-text">{w.text}</p>
            {w.command === undefined ? null : (
              <p class="RunYourOwn-text">
                <code class="RunYourOwn-command">{w.command}</code>
              </p>
            )}
            <a class="RunYourOwn-link" href={w.link.href}>
              {w.link.text}
            </a>
          </div>
        ))}
      </div>
    </Band>
  );
}
