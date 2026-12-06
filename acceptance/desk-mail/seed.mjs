// Helper (not a check): what the picture checks (18 to 20) put in the
// private database before they look, so every block of the Mail tab has
// something to show: readers in three languages on both editions, one not
// confirmed and one paused after bounces, and four sends (a morning and a
// weekly edition sent with their deliveries, a morning edition held, a
// notice sent).
import { address, DAY } from "./desk.mjs";

export function seedMail(local) {
  const now = Date.now();
  const ids = [];
  const readers = [
    [address("en1"), {}],
    [address("en2"), {}],
    [address("zh"), { lang: "zh" }],
    [address("ja"), { lang: "ja" }],
    [address("weekly"), { edition: "weekly" }],
    [address("pending"), { status: "pending" }],
  ];
  for (const [email, o] of readers) ids.push(local.addSubscriber(email, o));
  const paused = address("paused");
  const pid = local.addSubscriber(paused);
  local.prun(
    "UPDATE subscribers SET bounces_in_a_row = 3, stopped_at = ? WHERE id = ?",
    now - DAY,
    pid,
  );
  const sends = [
    ["send-p-1", "morning", "2026-01-06", null, "sent", now - 2 * DAY],
    ["send-p-2", "weekly", "2026-01-05", null, "sent", now - 3 * DAY],
    ["send-p-3", "morning", "2026-01-07", null, "held", now - DAY],
    ["send-p-4", "notice", null, "The morning edition went out twice", "sent", now - DAY / 2],
  ];
  for (const [id, kind, key, subject, status, at] of sends) {
    local.prun(
      "INSERT INTO sends (id, kind, edition_key, subject, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      kind,
      key,
      subject,
      status,
      kind === "morning" && status === "sent" ? null : "this-machine",
      at,
    );
    if (status !== "sent") continue;
    for (const [i, sid] of ids.slice(0, 4).entries()) {
      local.prun(
        "INSERT INTO deliveries (send_id, subscriber_id, status, attempts, error, updated_at) VALUES (?, ?, ?, 1, NULL, ?)",
        id,
        sid,
        i === 3 ? "bounced" : "delivered",
        at + 60000,
      );
    }
  }
  return { readers: readers.map(([e]) => e), paused };
}
