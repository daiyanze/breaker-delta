import { describe, expect, test } from "bun:test";
import { headerValue } from "./access-token.ts";

describe("headerValue", () => {
  test("drops white space pasted around a secret", () => {
    expect(headerValue("abc.access\n")).toBe("abc.access");
    expect(headerValue("  abc\r\n")).toBe("abc");
  });

  test("is null for an unset or empty value", () => {
    expect(headerValue(undefined)).toBeNull();
    expect(headerValue(" \n")).toBeNull();
  });

  test("is null for a value with a character a header cannot carry", () => {
    expect(headerValue("ab\ncd")).toBeNull();
    expect(headerValue("abé")).toBeNull();
  });
});
