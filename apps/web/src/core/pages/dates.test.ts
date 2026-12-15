import { describe, expect, test } from "bun:test";
import { stampDate } from "./dates.ts";

describe("a stamp's date", () => {
  test("short, in the page's language and the site's time zone", () => {
    const at = "2026-11-26T18:00:00+09:00";
    expect(stampDate(at, "en", "Asia/Tokyo")).toBe("Nov 26");
    expect(stampDate(at, "zh", "Asia/Tokyo")).toBe("11月26日");
    expect(stampDate(at, "ja", "Asia/Tokyo")).toBe("11月26日");
    // 00:30 on Nov 26 in Tokyo is still Nov 25 in Los Angeles.
    expect(stampDate("2026-11-26T00:30:00+09:00", "en", "America/Los_Angeles")).toBe("Nov 25");
  });
});
