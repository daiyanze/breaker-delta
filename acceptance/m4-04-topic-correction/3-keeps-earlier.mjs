// Criterion: "After a merge the surviving topic keeps the earlier formation
// date and the earlier prediction (#151)."
//
// Real surface: the site's API (`/api/v1/topics/<slug>`, served by `handle`)
// over the database of the pipeline's first run (fixtures, fake model),
// through `harness.mjs earlier`. Of two waves formed in that run, one is set
// a day earlier (its formation, its prediction's registration and due date,
// its wave_formed event), as if it had formed the day before. The earlier
// wave is merged into the later one with the desk's merge action. Whichever
// topic is left standing, its page must show the earlier formation date and
// the earlier prediction: the same criterion, hash, registration and due
// date, not the later wave's.
import { finish, scenario } from "./scenario.mjs";

const r = scenario("earlier");
const { early, late } = r.expected;
const failures = [];
const ms = (iso) => Date.parse(iso);
const whole = (n) => Math.floor(n / 1000) * 1000;
if (!r.survivor) {
  failures.push(`after merging ${early.slug} into ${late.slug}, neither topic is left standing`);
} else if (!r.page || r.page.formedAt === undefined) {
  failures.push(
    `the survivor ${r.survivor}'s page could not be read: ${JSON.stringify(r.page)?.slice(0, 160)}`,
  );
} else {
  if (ms(r.page.formedAt) !== whole(early.formedAt)) {
    failures.push(
      `the survivor ${r.survivor} shows formation ${r.page.formedAt}, not the earlier ${new Date(early.formedAt).toISOString()} (the later one is ${new Date(late.formedAt).toISOString()})`,
    );
  }
  const p = r.page.prediction;
  if (!p) {
    failures.push(`the survivor ${r.survivor} shows no prediction`);
  } else {
    if (p.hash !== early.prediction.hash || p.criterion?.text !== early.prediction.criterion) {
      failures.push(
        `the survivor ${r.survivor} shows the prediction with hash ${p.hash.slice(0, 12)}, not the earlier one's ${early.prediction.hash.slice(0, 12)}${p.hash === late.prediction.hash ? " (it is the later wave's)" : ""}`,
      );
    }
    if (ms(p.registeredAt) !== whole(early.prediction.registeredAt)) {
      failures.push(
        `the shown prediction was registered ${p.registeredAt}, not ${new Date(early.prediction.registeredAt).toISOString()}`,
      );
    }
    if (ms(p.dueAt) !== whole(early.prediction.dueAt)) {
      failures.push(
        `the shown prediction is due ${p.dueAt}, not ${new Date(early.prediction.dueAt).toISOString()}`,
      );
    }
  }
}
finish(
  failures,
  `after merging the earlier wave ${early.slug} into ${late.slug}, the survivor ${r.survivor} shows the earlier formation date and the earlier prediction`,
  "after a merge the survivor does not keep the earlier formation date and prediction",
);
