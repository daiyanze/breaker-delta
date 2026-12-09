/** @jsxImportSource preact */
/** The 404 page (#488), in the language of the address, with a link to the front page. */
import type { Language } from "@bd/contracts";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import { ICON_LINKS } from "./head.tsx";
import { word } from "./text.ts";

export function notFoundPage(lang: Language): VNode {
  return (
    <Document
      lang={lang}
      title={`${word(lang, "notFound.page")} · Breaker Delta`}
      skip={word(lang, "skip.main")}
      head={
        <>
          <meta name="robots" content="noindex" />
          {ICON_LINKS.map((link) => (
            <link key={link.href} {...link} />
          ))}
        </>
      }
    >
      <main id={MAIN_ID} tabindex={-1}>
        <h1>{word(lang, "notFound.page")}</h1>
        <p>
          <a href={pathIn("/", lang)}>{word(lang, "notFound.home")}</a>
        </p>
      </main>
    </Document>
  );
}
