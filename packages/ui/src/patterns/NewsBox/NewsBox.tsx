/** @jsxImportSource preact */
/**
 * The newspaper box (front page redesign, 2026-12;
 * `design/system/components/NewsBox`): a standing vending box at the top of
 * the front band's right rail, in place of the newsstand strip that opened
 * the page. Delta naps on its lid. Under a red sign, a window shows the
 * edition the page shows; under it the slot is the subscribe form
 * (`SubscribeForm`), and the rack holds the last few editions
 * (`EditionPaper`), the next one (`NextEdition`) and the link to the whole
 * newsstand. Styles: `NewsBox.css`.
 *
 * Everything works without JavaScript; the form and the countdown are
 * their own islands.
 */
import type { VNode } from "preact";
import { EditionPaper, type EditionPaperProps } from "../EditionPaper/EditionPaper.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";
import NextEdition, { type NextEditionProps } from "../NextEdition/NextEdition.island.tsx";
import { SubscribeForm, type SubscribeFormProps } from "../SubscribeForm/SubscribeForm.tsx";

export interface NewsBoxProps {
  /** The section's name, "Newspaper box"; read out, not shown. */
  name: string;
  /** The red sign, "Self-service papers". */
  sign: string;
  /** In the window: the edition the page shows. */
  edition: {
    /** Its title, "The 14:00 edition". */
    title: string;
    /** Its tallest wave's headline, in the headline's own language; left out with no wave up. */
    headline?: { text: string; lang: string };
    /** One line of facts, "Sea state: choppy. 16 waves up." */
    facts: string;
  };
  /** Only when that edition is not the latest: the way back. */
  back?: { href: string; label: string };
  /** The slot: the subscribe form; left out when the site sends no email. */
  subscribe?: SubscribeFormProps;
  /** What the rack is, "The latest editions". */
  rackLabel: string;
  /** The rack's papers, newest first. */
  papers: readonly EditionPaperProps[];
  next: NextEditionProps;
  /** A link to a page with every earlier edition; left out while the site has none. */
  earlier?: { href: string; text: string };
}

export function NewsBox(props: NewsBoxProps): VNode {
  const { edition, back, subscribe } = props;
  return (
    <section class="NewsBox" aria-label={props.name}>
      <div class="NewsBox-cat">
        <Mascot mascot="delta" pose="napping" />
      </div>
      <div class="NewsBox-box">
        <p class="NewsBox-sign">{props.sign}</p>
        <div class="NewsBox-window">
          <h2 class="NewsBox-title">{edition.title}</h2>
          {edition.headline === undefined ? null : (
            <p class="NewsBox-headline" lang={edition.headline.lang}>
              {edition.headline.text}
            </p>
          )}
          <p class="NewsBox-facts">{edition.facts}</p>
          {back === undefined ? null : (
            <a class="NewsBox-back" href={back.href}>
              {back.label}
            </a>
          )}
        </div>
        {subscribe === undefined ? null : (
          <div class="NewsBox-slot">
            <SubscribeForm {...subscribe} />
          </div>
        )}
        <div class="NewsBox-rack">
          <ol class="NewsBox-papers" aria-label={props.rackLabel}>
            {props.papers.map((paper) => (
              <li key={paper.href} class="NewsBox-paper">
                <EditionPaper {...paper} />
              </li>
            ))}
          </ol>
          <NextEdition {...props.next} />
          {props.earlier === undefined ? null : (
            <a class="NewsBox-earlier" href={props.earlier.href}>
              {props.earlier.text}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
