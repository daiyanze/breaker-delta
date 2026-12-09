/** @jsxImportSource preact */
/**
 * The landing page's front page. A placeholder until its sections are
 * built (#483 to #487): the document, its skip link and an empty `<main>`
 * with the product's name.
 */
import { Document, MAIN_ID } from "@bd/ui/runtime";
import type { VNode } from "preact";

export function homePage(): VNode {
  return (
    <Document lang="en" title="Breaker Delta" skip="Skip to content">
      <main id={MAIN_ID} tabindex={-1}>
        <h1>Breaker Delta</h1>
      </main>
    </Document>
  );
}
