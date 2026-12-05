import { describe, expect, test } from "bun:test";
import { CONFIRM_LINK_TTL_MS, checkConfirmToken, makeConfirmToken } from "./confirm-link.ts";

// #143: the confirmation link is valid for 48 hours.

const SECRET = "test-secret-not-a-real-one";
const MADE = Date.parse("2026-11-20T08:00:00Z");
const HOUR = 3_600_000;

describe("the confirmation link (issue 143)", () => {
  test("48 hours: the link works just before 48 hours have passed", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    expect(await checkConfirmToken(SECRET, token, MADE)).toEqual({
      ok: true,
      subscriberId: "sub-1",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 48 * HOUR - 1)).toEqual({
      ok: true,
      subscriberId: "sub-1",
    });
  });

  test("48 hours: the link is refused once 48 hours have passed", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    expect(await checkConfirmToken(SECRET, token, MADE + 48 * HOUR)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 72 * HOUR)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(CONFIRM_LINK_TTL_MS).toBe(48 * HOUR);
  });

  test("a token changed in any part, or signed with another secret, is refused", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    const [id, made, mac] = token.split(".") as [string, string, string];
    const later = (MADE + 47 * HOUR).toString(36);
    for (const forged of [
      `${id}.${later}.${mac}`,
      `${btoa("sub-2")}.${made}.${mac}`,
      `${id}.${made}.${mac.slice(0, -1)}A`,
      await makeConfirmToken("another-secret", "sub-1", MADE),
      "not-a-token",
    ]) {
      expect(await checkConfirmToken(SECRET, forged, MADE + HOUR)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
  });

  test("a token made in the future is refused", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE + HOUR);
    expect(await checkConfirmToken(SECRET, token, MADE)).toEqual({ ok: false, reason: "invalid" });
  });
});
