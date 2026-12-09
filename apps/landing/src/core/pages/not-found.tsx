/** @jsxImportSource preact */
/** The 404 page (#488), in the language of the address, with a link to the front page. */
import type { Language } from "@bd/contracts";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { pathIn } from "../languages.ts";
import { translator } from "../strings/index.ts";
import { ICON_LINKS } from "./head.tsx";

export function notFoundPage(lang: Language): VNode {
  return (
    <Document
      lang={lang}
      title={`${translator(lang)("notFound.page")} · Breaker Delta`}
      skip={translator(lang)("skip.main")}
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
        <h1>{translator(lang)("notFound.page")}</h1>
        <p>
          <a href={pathIn("/", lang)}>{translator(lang)("notFound.home")}</a>
        </p>
      </main>
    </Document>
  );
}
