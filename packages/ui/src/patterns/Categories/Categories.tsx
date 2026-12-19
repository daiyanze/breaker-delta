/** @jsxImportSource preact */
/**
 * The front page's categories block (owner, 2026-12-19, design "B2"): one
 * column per category, its tallest wave first and the next ones under it.
 * Spec: `SPEC.md`; styles: `Categories.css`.
 */
import type { VNode } from "preact";

export interface CategoryWave {
  href: string;
  /** The wave's title, with its own language. */
  title: { text: string; lang: string };
  height: number;
  /** Formed today: the number is red. */
  isNew: boolean;
}

export interface Category {
  /** The category's key: the list's key, never shown. */
  key: string;
  /** Its name in the page's language. */
  name: string;
  /** "3 waves". */
  count: string;
  /** Its waves, tallest first; the first is drawn as the category's lead. */
  waves: CategoryWave[];
}

export interface CategoriesProps {
  /** The block's heading, e.g. "Sections". */
  title: string;
  /** One line beside the heading. */
  note: string;
  categories: Category[];
}

/** Waves drawn under a category's lead. */
export const CATEGORY_MORE = 2;

const number = (wave: CategoryWave, cls: string): VNode => (
  <span class={cls} {...(wave.isNew ? { "data-new": "true" } : {})}>
    {wave.height}
  </span>
);

export function Categories(props: CategoriesProps): VNode {
  return (
    <section class="Categories" aria-label={props.title}>
      <div class="Categories-head">
        <h2 class="Categories-title">{props.title}</h2>
        <p class="Categories-note">{props.note}</p>
      </div>
      <ul class="Categories-grid">
        {props.categories.map((category) => {
          const [lead, ...rest] = category.waves;
          if (lead === undefined) return null;
          return (
            <li class="Categories-item" key={category.key}>
              <p class="Categories-label">
                <strong class="Categories-name">{category.name}</strong>
                <span class="Categories-count">{category.count}</span>
              </p>
              <h3 class="Categories-lead">
                <a class="Categories-link" href={lead.href} lang={lead.title.lang}>
                  {lead.title.text}
                </a>
                {number(lead, "Categories-number")}
              </h3>
              {rest.length === 0 ? null : (
                <ul class="Categories-more">
                  {rest.slice(0, CATEGORY_MORE).map((wave) => (
                    <li key={wave.href}>
                      <a class="Categories-row" href={wave.href}>
                        <span class="Categories-row-title" lang={wave.title.lang}>
                          {wave.title.text}
                        </span>
                        {number(wave, "Categories-row-number")}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
