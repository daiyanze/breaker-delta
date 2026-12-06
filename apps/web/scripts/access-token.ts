/** The Access service token's values for the preview smoke test (preview-smoke.ts). */

/**
 * A token value as a header can carry it: the secret's surrounding white
 * space (a newline pasted with it) dropped. Null when it is unset, or still
 * holds a character a header cannot: the caller says so without printing it.
 */
export function headerValue(raw: string | undefined): string | null {
  const value = raw?.trim() ?? "";
  if (value === "") return null;
  // Visible ASCII and inner spaces and tabs only (RFC 9110 field-value).
  return /^[\x21-\x7e]([\x20-\x7e\t]*[\x21-\x7e])?$/.test(value) ? value : null;
}
