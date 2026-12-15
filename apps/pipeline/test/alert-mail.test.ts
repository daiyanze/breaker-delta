/**
 * Alert mail (#84): new alerts go out in one message, each alert once; a
 * message the transport could not send is tried again.
 */
import { Database as SQLite } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { sqliteDatabase } from "@bd/db/bun";
import type { MailOutcome, MailTransport, OutgoingMail } from "@bd/ports";
import type { Alert } from "../src/core/alerts.ts";
import { alertKey, mailAlerts, notifyOwner } from "../src/core/mail/alert-mail.ts";
import { migrate } from "../src/local/migrate.ts";
import { PRIVATE_MIGRATIONS } from "../src/local/migrations.ts";

function setup(answer: () => MailOutcome = () => ({ kind: "sent" })) {
  const sqlite = new SQLite(":memory:");
  migrate(sqlite, PRIVATE_MIGRATIONS);
  const sent: OutgoingMail[] = [];
  const transport: MailTransport = {
    name: "smtp",
    send: async (m) => {
      const a = answer();
      if (a.kind === "sent") sent.push(m);
      return a;
    },
    close: async () => {},
  };
  const deps = {
    privateDb: sqliteDatabase(sqlite),
    transport,
    to: "owner@example.org",
    from: { email: "desk@example.org", name: "BD" },
    siteName: "Breaker Delta",
    now: 1,
  };
  return { sqlite, sent, deps };
}

const failed: Alert = { kind: "run-failed", slot: "20261119T0500", step: "scan", since: 0 };
const silent: Alert = { kind: "queue-silent", lastPollAt: null, promptVersion: "v1", since: 0 };

describe("alert mail", () => {
  test("new alerts go out in one message to the owner; each is mailed once", async () => {
    const { sent, deps } = setup();
    expect(await mailAlerts([failed, silent], deps)).toBe(2);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("owner@example.org");
    expect(sent[0]?.subject).toBe("[Breaker Delta] Alert: run-failed, queue-silent");
    expect(sent[0]?.text).toContain("Run 20261119T0500 failed at step scan.");
    expect(sent[0]?.text).toContain("has never polled with the current prompt version");
    expect(await mailAlerts([failed, silent], deps)).toBe(0);
    expect(sent).toHaveLength(1);
  });

  test("the same alert seen before and after the run is one line", async () => {
    const { sent, deps } = setup();
    expect(await mailAlerts([failed, failed], deps)).toBe(1);
    expect(sent[0]?.text.match(/failed at step/g)).toHaveLength(1);
  });

  test("a message not sent is not recorded, so the next tick tries again", async () => {
    let answer: MailOutcome = { kind: "retry", error: "smtp 451" };
    const { sent, deps } = setup(() => answer);
    expect(await mailAlerts([failed], deps)).toBe(0);
    answer = { kind: "sent" };
    expect(await mailAlerts([failed], deps)).toBe(1);
    expect(sent).toHaveLength(1);
  });

  test("keys name the alert, never an address", () => {
    expect(alertKey(failed)).toBe("run-failed:20261119T0500");
    expect(alertKey(silent)).toBe("queue-silent:v1:never");
    expect(
      alertKey({ kind: "no-run", lastSlot: "20261119T0400", lastStartedAt: 0, since: 0 }),
    ).toBe("no-run:20261119T0400");
  });
});

describe("notifyOwner", () => {
  const settings = {
    mailDelivery: "smtp" as const,
    mailFromAddress: "desk@example.org",
    mailFromName: "",
    siteName: "Breaker Delta",
  };
  function owner(over: Partial<Parameters<typeof notifyOwner>[1]> = {}) {
    const { sqlite, sent, deps } = setup();
    const warned: string[] = [];
    return {
      sqlite,
      sent,
      warned,
      deps: {
        privateDb: deps.privateDb,
        transport: () => deps.transport,
        to: "owner@example.org" as string | undefined,
        settings,
        now: 1,
        warn: (m: string) => warned.push(m),
        ...over,
      },
    };
  }

  test("mails nothing with mail off, no sender, no ALERT_EMAIL or no transport", async () => {
    for (const over of [
      { settings: { ...settings, mailDelivery: "off" as const } },
      { settings: { ...settings, mailFromAddress: "" } },
      { to: undefined },
      { to: "" },
      { transport: () => null },
    ]) {
      const { sent, deps } = owner(over);
      expect(await notifyOwner([failed], deps)).toBe(0);
      expect(sent).toHaveLength(0);
    }
  });

  test("mails the owner when everything is set", async () => {
    const { sent, deps } = owner();
    expect(await notifyOwner([failed], deps)).toBe(1);
    expect(sent[0]?.from).toEqual({ email: "desk@example.org", name: "Breaker Delta" });
  });

  test("never throws: a failed record is warned about, with no address in the warning", async () => {
    const { sqlite, warned, deps } = owner();
    sqlite.run("DROP TABLE alert_mails");
    expect(await notifyOwner([failed], deps)).toBe(0);
    expect(warned).toHaveLength(1);
    expect(warned[0]).not.toContain("@");
  });
});
