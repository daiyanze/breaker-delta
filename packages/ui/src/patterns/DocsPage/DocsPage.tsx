/** @jsxImportSource preact */
/**
 * A page of the docs site (ADR 0028, amendment of 2026-12-13): the layout of
 * open-source docs sites, in three columns. On the left the list of every
 * page, in groups, the current one marked; in the middle the page (the group
 * it is in, its title, its summary, the date it changed, then its sections,
 * each a heading over its text, and links to the previous and next page);
 * on the right the page's own contents, a link per section. The first page
 * may show cards under its header, one per page to start from; a page of
 * numbered steps shows them as a row of links there. The side
 * columns stay in view while the text scrolls.
 *
 * Below `THREE_COLUMNS_FROM` the contents fold into a disclosure above the
 * text; below `TWO_COLUMNS_FROM` the list of pages does too. Both open
 * without JavaScript. Each list is drawn twice, a column and a disclosure,
 * and the stylesheet shows one, so the page needs no script to move it. Not
 * an island. The masthead is the page's, above this. Styles: `DocsPage.css`.
 */
import type { VNode } from "preact";
import { MAIN_ID } from "../../runtime/index.ts";
import { type CopyWords, type TextSection, textBlock } from "../TextPage/TextPage.tsx";

export interface DocsLink {
  href: string;
  /** The page's name in the list, in the page's language. */
  label: string;
  /** The page this is: marked, with `aria-current`. */
  current?: boolean;
}

export interface DocsGroup {
  /** The group's name: "Self-hosting". */
  label: string;
  links: readonly DocsLink[];
}

export interface DocsPageProps {
  /** The page's one `h1`: "Deploying to Cloudflare." */
  title: string;
  /** One sentence under the title. */
  summary: string;
  /** The name of the group the page is in, above the title. */
  group?: string;
  /**
   * When the text last changed: the words before the date ("Last updated"),
   * the day as `YYYY-MM-DD` for `<time datetime>`, and the date as written.
   */
  updated: { label: string; date: string; text: string };
  sections: readonly TextSection[];
  /**
   * The text's language when it is not the page's: an untranslated page
   * shows the English text, marked `lang="en"`, under `notice`.
   */
  textLang?: string;
  /** One line above the text, in the page's language: "This page is not translated yet." */
  notice?: string;
  /** Every page, in groups, in order. */
  nav: {
    /** The list's accessible name: "Pages". */
    label: string;
    /** The phone disclosure's button text: "All pages". */
    menu: string;
    groups: readonly DocsGroup[];
  };
  /**
   * The first page's ways in, under its header: a heading ("Where to
   * start") and a card per page, its name and its summary.
   */
  cards?: { label: string; items: readonly { href: string; title: string; text: string }[] };
  /** The words on each code block's copy button; without them a block has none. */
  copy?: CopyWords;
  /**
   * The accessible name of the row of steps ("Steps"). A page whose
   * sections are numbered ("1. Get the code") shows them as a row of links
   * under its header, from two numbered sections on.
   */
  steps?: string;
  /** The contents' heading and accessible name: "On this page". */
  contents: string;
  /** The pages before and after this one in the list, with their words ("Previous", "Next"). */
  pager?: {
    label: string;
    prev?: { href: string; label: string; kicker: string };
    next?: { href: string; label: string; kicker: string };
  };
}

function pageList(groups: readonly DocsGroup[]): VNode[] {
  return groups.map((g) => (
    <div key={g.label} class="DocsPage-group">
      <p class="DocsPage-groupName">{g.label}</p>
      <ul class="DocsPage-links">
        {g.links.map((l) => (
          <li key={l.href}>
            <a
              class="DocsPage-link"
              href={l.href}
              {...(l.current === true ? { "aria-current": "page" } : {})}
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** A numbered section's number and its name: "1. Get the code" is ["1", "Get the code"]. */
const STEP = /^(\d+)[.．、]\s*(.+)$/u;

function contents(sections: readonly TextSection[]): VNode {
  return (
    <ul class="DocsPage-contents">
      {sections.map((s) => (
        <li key={s.id}>
          <a class="DocsPage-entry" href={`#${s.id}`}>
            {s.heading}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function DocsPage(props: DocsPageProps): VNode {
  const { nav, updated, pager } = props;
  const steps = props.sections.flatMap((s) => {
    const m = STEP.exec(s.heading);
    return m === null ? [] : [{ id: s.id, number: m[1] ?? "", name: m[2] ?? "" }];
  });
  return (
    <div class="DocsPage">
      <nav class="DocsPage-nav" aria-label={nav.label}>
        {pageList(nav.groups)}
      </nav>
      <main class="DocsPage-main" id={MAIN_ID} tabindex={-1}>
        <details class="DocsPage-fold DocsPage-navFold">
          <summary class="DocsPage-summary">{nav.menu}</summary>
          <nav aria-label={nav.label}>{pageList(nav.groups)}</nav>
        </details>
        {props.notice === undefined ? null : <p class="DocsPage-notice">{props.notice}</p>}
        <article class="DocsPage-article" {...(props.textLang ? { lang: props.textLang } : {})}>
          <header class="DocsPage-head">
            {props.group === undefined ? null : <p class="DocsPage-kicker">{props.group}</p>}
            <h1 class="DocsPage-title">{props.title}</h1>
            <p class="DocsPage-lead">{props.summary}</p>
            <p class="DocsPage-updated">
              {updated.label} <time datetime={updated.date}>{updated.text}</time>
            </p>
          </header>
          {props.cards === undefined || props.cards.items.length === 0 ? null : (
            <section class="DocsPage-section" aria-labelledby="docs-cards">
              <h2 id="docs-cards" class="DocsPage-heading">
                {props.cards.label}
              </h2>
              <ul class="DocsPage-cards">
                {props.cards.items.map((c) => (
                  <li key={c.href}>
                    <a class="DocsPage-card" href={c.href}>
                      <span class="DocsPage-cardTitle">{c.title}</span>
                      <span class="DocsPage-cardText">{c.text}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {steps.length < 2 || props.steps === undefined ? null : (
            <nav class="DocsPage-steps" aria-label={props.steps}>
              <ol class="DocsPage-stepList">
                {steps.map((st) => (
                  <li key={st.id}>
                    <a class="DocsPage-stepLink" href={`#${st.id}`}>
                      <span class="DocsPage-stepNumber" aria-hidden="true">
                        {st.number}
                      </span>
                      {st.name}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          {props.sections.length === 0 ? null : (
            <details class="DocsPage-fold DocsPage-tocFold">
              <summary class="DocsPage-summary">{props.contents}</summary>
              <nav aria-label={props.contents}>{contents(props.sections)}</nav>
            </details>
          )}
          {props.sections.map((s) => (
            <section key={s.id} class="DocsPage-section" aria-labelledby={s.id}>
              <h2 id={s.id} class="DocsPage-heading">
                {s.heading}
              </h2>
              <div class="TextPage-body">{s.body.map((b, i) => textBlock(b, i, props.copy))}</div>
            </section>
          ))}
        </article>
        {pager === undefined || (pager.prev === undefined && pager.next === undefined) ? null : (
          <nav class="DocsPage-pager" aria-label={pager.label}>
            {pager.prev === undefined ? null : (
              <a class="DocsPage-step" href={pager.prev.href} rel="prev">
                <span class="DocsPage-stepKicker">{pager.prev.kicker}</span>
                {pager.prev.label}
              </a>
            )}
            {pager.next === undefined ? null : (
              <a class="DocsPage-step" data-next href={pager.next.href} rel="next">
                <span class="DocsPage-stepKicker">{pager.next.kicker}</span>
                {pager.next.label}
              </a>
            )}
          </nav>
        )}
      </main>
      {props.sections.length === 0 ? null : (
        <nav class="DocsPage-toc" aria-label={props.contents}>
          <p class="DocsPage-groupName">{props.contents}</p>
          {contents(props.sections)}
        </nav>
      )}
    </div>
  );
}
