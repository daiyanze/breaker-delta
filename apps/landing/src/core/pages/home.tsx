/** @jsxImportSource preact */
/**
 * The landing page's front page in one language. A placeholder until its
 * sections are built (#483 to #487): the document, its head (#488), its
 * skip link and a `<main>` with the product's name.
 */
import type { Language } from "@bd/contracts";
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";
import { translator } from "../strings/index.ts";
import { landingHead } from "./head.tsx";

export function homePage(lang: Language, origin: string): VNode {
  const t = translator(lang);
  return (
    <Document
      lang={lang}
      title={t("landing.title")}
      skip={t("skip.main")}
      head={landingHead("/", lang, origin)}
    >
      <main id={MAIN_ID} tabindex={-1}>
        <h1>Breaker Delta</h1>
      </main>
    </Document>
  );
}
