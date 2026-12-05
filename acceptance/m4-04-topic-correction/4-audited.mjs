// Criterion: "Actions are audited."
//
// Real surface: the desk's four corrections on the database of the
// pipeline's first run (fixtures, fake model), through `harness.mjs audit`,
// by the editor editor@example.org signed in with Access: rename a wave,
// reassign an echo to it, split an echo out of another wave, merge an echo
// topic into the first wave. After each, read back from the stored audit:
// - `topic_edits` (the audit trail of topic corrections, docs/schema.md):
//   rows of that kind, by that editor, at the time of the action, naming the
//   topics involved; a merge and a split one row per echo moved, a reassign
//   the echo it moved.
// - `desk_audit` (one row per desk action): at least one row by that editor
//   and sign-in method at the time of the action.
import { finish, scenario } from "./scenario.mjs";

const { editor, done } = scenario("audit");
const failures = [];
for (const d of done) {
  const edits = d.edits.filter((e) => e.kind === d.kind);
  const label = `${d.kind} of ${d.topicId}`;
  if (edits.length === 0) {
    failures.push(
      `${label} wrote no ${d.kind} row in topic_edits (wrote ${d.edits.length} other rows)`,
    );
  } else {
    const wrong = edits.filter((e) => e.editor !== editor.id || e.at !== d.at);
    if (wrong.length > 0) {
      failures.push(
        `${label}: topic_edits rows not by ${editor.id} at the action's time: ${JSON.stringify(wrong[0])}`,
      );
    }
    const pair = (e) => [e.topicId, e.otherTopicId].sort().join(" ");
    const want = [d.topicId, d.other]
      .filter((x) => x !== null)
      .sort()
      .join(" ");
    if (d.kind === "rename") {
      if (!edits.some((e) => e.topicId === d.topicId))
        failures.push(`${label}: no rename row names the topic`);
    } else if (d.kind === "split") {
      if (!edits.every((e) => pair(e) === want))
        failures.push(`${label}: rows do not name the topic and the one split off (${want})`);
    } else if (!edits.every((e) => e.topicId === d.topicId && e.otherTopicId === d.other)) {
      failures.push(
        `${label}: rows do not name ${d.topicId} with ${d.other} as the other topic: ${JSON.stringify(edits[0])}`,
      );
    }
    if (d.echoes.length > 0) {
      const named = new Set(edits.map((e) => e.echoId));
      const unnamed = d.echoes.filter((id) => !named.has(id));
      if (unnamed.length > 0)
        failures.push(
          `${label}: no row for ${unnamed.length} of the ${d.echoes.length} echoes it moved`,
        );
    }
  }
  const desk = d.desk.filter(
    (a) => a.editor === editor.id && a.method === editor.method && a.at === d.at,
  );
  if (desk.length === 0)
    failures.push(`${label} wrote no desk_audit row by ${editor.id} (${editor.method})`);
}
finish(
  failures,
  `rename, reassign, split and merge each left topic_edits rows naming the editor, time, topics and echoes moved, and a desk_audit row (${done.map((d) => `${d.kind}: ${d.edits.length}+${d.desk.length}`).join(", ")})`,
  "topic corrections are not audited",
);
