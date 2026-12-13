/**
 * The groups of the list of pages, in order (ADR 0028, amendment of
 * 2026-12-13). A page names its group in its front matter; the group's name
 * is the interface string `group.<id>`.
 */
export const GROUPS = ["start", "reading", "self-hosting", "operating", "reference"] as const;
export type Group = (typeof GROUPS)[number];
