import { describe, expect, test } from "bun:test";
import {
  CONFIRM_LINK_TTL_MS,
  checkConfirmToken,
  checkSubscriberToken,
  makeConfirmToken,
  makeSubscriberToken,
} from "./confirm-link.ts";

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

// #81: the subscriber's token, for the preferences and unsubscribe links.
describe("the subscriber's token (issue 81)", () => {
  test("is accepted with its secret, at any age, and names the subscriber", async () => {
    const token = await makeSubscriberToken(SECRET, "sub-1");
    expect(await checkSubscriberToken(SECRET, token)).toBe("sub-1");
    expect(await makeSubscriberToken(SECRET, "sub-1")).toBe(token);
  });

  test("is refused when changed, or signed with another secret", async () => {
    const token = await makeSubscriberToken(SECRET, "sub-1");
    const [id, mac] = token.split(".") as [string, string];
    for (const forged of [
      `${btoa("sub-2")}.${mac}`,
      `${id}.${mac.slice(0, -1)}A`,
      await makeSubscriberToken("another-secret", "sub-1"),
      "not-a-token",
      `.${mac}`,
    ]) {
      expect(await checkSubscriberToken(SECRET, forged)).toBeNull();
    }
  });

  test("a confirm token is never a subscriber token, nor the other way round", async () => {
    const confirm = await makeConfirmToken(SECRET, "sub-1", MADE);
    const manage = await makeSubscriberToken(SECRET, "sub-1");
    expect(await checkSubscriberToken(SECRET, confirm)).toBeNull();
    expect(await checkConfirmToken(SECRET, manage, MADE + HOUR)).toEqual({
      ok: false,
      reason: "invalid",
    });
    // Even the confirm token's id and signature, in the subscriber token's shape.
    const [id, , mac] = confirm.split(".") as [string, string, string];
    expect(await checkSubscriberToken(SECRET, `${id}.${mac}`)).toBeNull();
  });
});
