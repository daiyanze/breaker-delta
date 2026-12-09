/** @jsxImportSource preact */
/**
 * The landing page's front page in one language. A placeholder until its
 * sections are built (#483 to #487): the document, its head (#488), its
 * skip link and a `<main>` with the product's name.
 */
import type { Language } from "@bd/contracts";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { landingHead } from "./head.tsx";
import { word } from "./text.ts";

export function homePage(lang: Language, origin: string): VNode {
  return (
    <Document
      lang={lang}
      title="Breaker Delta"
      skip={word(lang, "skip.main")}
      head={landingHead("/", lang, origin)}
    >
      <main id={MAIN_ID} tabindex={-1}>
        <h1>Breaker Delta</h1>
      </main>
    </Document>
  );
}
