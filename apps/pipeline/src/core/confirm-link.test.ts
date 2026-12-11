import { describe, expect, test } from "bun:test";
import {
  checkConfirmToken,
  checkSubscriberToken,
  makeConfirmToken,
  makeSubscriberToken,
  subscriberTokenId,
} from "./confirm-link.ts";

// #143: the confirmation link is valid for `pendingDeleteHours` (default 48).

const SECRET = "test-secret-not-a-real-one";
const MADE = Date.parse("2026-11-20T08:00:00Z");
const HOUR = 3_600_000;

describe("the confirmation link (issue 143)", () => {
  test("48 hours: the link works just before 48 hours have passed", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    expect(await checkConfirmToken(SECRET, token, MADE, 48)).toEqual({
      ok: true,
      subscriberId: "sub-1",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 48 * HOUR - 1, 48)).toEqual({
      ok: true,
      subscriberId: "sub-1",
    });
  });

  test("48 hours: the link is refused once 48 hours have passed", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    expect(await checkConfirmToken(SECRET, token, MADE + 48 * HOUR, 48)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 72 * HOUR, 48)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  test("the link's life is the hours it is given: pendingDeleteHours", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE);
    expect(await checkConfirmToken(SECRET, token, MADE + 71 * HOUR, 72)).toEqual({
      ok: true,
      subscriberId: "sub-1",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 72 * HOUR, 72)).toEqual({
      ok: false,
      reason: "expired",
    });
    expect(await checkConfirmToken(SECRET, token, MADE + 24 * HOUR, 24)).toEqual({
      ok: false,
      reason: "expired",
    });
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
      expect(await checkConfirmToken(SECRET, forged, MADE + HOUR, 48)).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
  });

  test("a token made in the future is refused", async () => {
    const token = await makeConfirmToken(SECRET, "sub-1", MADE + HOUR);
    expect(await checkConfirmToken(SECRET, token, MADE, 48)).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

// #81: the subscriber's token, for the preferences and unsubscribe links.
const KEY = "row-key-1";

describe("the subscriber's token (issue 81)", () => {
  test("is accepted with its secret and the row's key, at any age, and names the subscriber", async () => {
    const token = await makeSubscriberToken(SECRET, "sub-1", KEY);
    expect(subscriberTokenId(token)).toBe("sub-1");
    expect(await checkSubscriberToken(SECRET, token, KEY)).toBe(true);
    expect(await makeSubscriberToken(SECRET, "sub-1", KEY)).toBe(token);
  });

  test("another key for the row revokes it; an empty key signs and accepts nothing", async () => {
    const token = await makeSubscriberToken(SECRET, "sub-1", KEY);
    expect(await checkSubscriberToken(SECRET, token, "row-key-2")).toBe(false);
    expect(await checkSubscriberToken(SECRET, token, "")).toBe(false);
    expect(makeSubscriberToken(SECRET, "sub-1", "")).rejects.toThrow();
  });

  test("is refused when changed, or signed with another secret", async () => {
    const token = await makeSubscriberToken(SECRET, "sub-1", KEY);
    const [id, mac] = token.split(".") as [string, string];
    const last = mac.endsWith("A") ? "B" : "A";
    for (const forged of [
      `${btoa("sub-2")}.${mac}`,
      `${id}.${mac.slice(0, -1)}${last}`,
      await makeSubscriberToken("another-secret", "sub-1", KEY),
      "not-a-token",
      `.${mac}`,
    ]) {
      expect(await checkSubscriberToken(SECRET, forged, KEY)).toBe(false);
    }
    expect(subscriberTokenId("not-a-token")).toBeNull();
  });

  test("a confirm token is never a subscriber token, nor the other way round", async () => {
    const confirm = await makeConfirmToken(SECRET, "sub-1", MADE);
    const manage = await makeSubscriberToken(SECRET, "sub-1", KEY);
    expect(subscriberTokenId(confirm)).toBeNull();
    expect(await checkSubscriberToken(SECRET, confirm, KEY)).toBe(false);
    expect(await checkConfirmToken(SECRET, manage, MADE + HOUR, 48)).toEqual({
      ok: false,
      reason: "invalid",
    });
    // Even the confirm token's id and signature, in the subscriber token's shape.
    const [id, , mac] = confirm.split(".") as [string, string, string];
    expect(await checkSubscriberToken(SECRET, `${id}.${mac}`, KEY)).toBe(false);
  });
});
