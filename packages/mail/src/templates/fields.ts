/**
 * The templates a desk email can use (#156) and the fields each asks for
 * (boards 49 and 52), in the order the desk shows them. A self-hoster who
 * adds a template adds it here and in `render` (`../index.ts`), and the desk
 * offers it. Field names are keys of the desk's string table (`mail.f.*`).
 */
export const TEMPLATE_NAMES = ["notice", "correction", "announcement", "letter"] as const;
export type TemplateName = (typeof TEMPLATE_NAMES)[number];

export const FIELD_NAMES = [
  "greeting",
  "headline",
  "wrote",
  "should",
  "message",
  "signoff",
  "buttonLabel",
  "buttonHref",
] as const;
export type FieldName = (typeof FIELD_NAMES)[number];

export interface TemplateFields {
  /** In the order shown. */
  fields: readonly FieldName[];
  /** Fields that must be filled in English before the email can be sent. */
  required: readonly FieldName[];
}

export const TEMPLATE_FIELDS: { readonly [T in TemplateName]: TemplateFields } = {
  notice: {
    fields: ["headline", "message", "buttonLabel", "buttonHref"],
    required: ["headline", "message"],
  },
  correction: {
    fields: ["headline", "wrote", "should", "message", "buttonLabel", "buttonHref"],
    required: ["headline", "wrote", "should"],
  },
  announcement: {
    fields: ["headline", "message", "buttonLabel", "buttonHref"],
    required: ["headline", "message"],
  },
  letter: { fields: ["greeting", "message", "signoff"], required: ["message"] },
};
