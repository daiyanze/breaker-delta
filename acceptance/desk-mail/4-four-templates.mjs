// Criterion: "Four templates ship: Notice, Correction, Announcement, Letter
// (layout on board 50, form fields on boards 49 and 52). Templates are React
// Email files in the repository, bundled at build time, so a self-hoster can
// add one and redeploy; the three edition emails use the same components."
//
// Real surface first: local mode, the desk's Mail tab. "Write an email"
// offers the four templates. Each is chosen and its fields filled (boards 49
// and 52: Notice and Announcement a headline and a message; Correction a
// headline, "We wrote", "It should say" and a message; Letter a greeting, a
// message and a sign-off), and the live preview shows board 50's layout:
// - every one under the masthead "Breaker Delta";
// - Notice with the label "A notice from the desk", Announcement with "New
//   at Breaker Delta", Correction with "Correction", "We wrote" struck
//   through and "It should say" in bold;
// - Letter with none of those labels and no headline: the greeting first,
//   then the message, then the sign-off.
// Then the repository (a structure check): one folder holds the four
// templates as `.tsx` files named after them, each a React file in a
// package that renders with React Email (depends on `@react-email/*`), and
// the four and the three edition emails (packages/mail/src/Confirm.tsx,
// Morning.tsx, Weekly.tsx) all import, directly or through other files of
// the repository, one shared component file.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  browser,
  choose,
  fail,
  field,
  launch,
  main,
  openDesk,
  openMail,
  preview,
  R,
  ROOT,
  S,
  settle,
} from "./desk.mjs";

const NAMES = ["Notice", "Correction", "Announcement", "Letter"];

/** Repository files (no node_modules, acceptance, design, .git). */
function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".git", "acceptance", "design", ".bd-data", "dist"].includes(name))
      continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) files(p, out);
    else out.push(p);
  }
  return out;
}

/** The repository files `file` imports, and whether it imports @react-email. */
function imports(file) {
  const text = readFileSync(file, "utf8");
  const specs = [...text.matchAll(/(?:import|export)[^"'`;]*?from\s*["']([^"']+)["']/g)].map(
    (m) => m[1],
  );
  const local = [];
  let reactEmail = false;
  for (const s of specs) {
    if (s.startsWith("@react-email/")) reactEmail = true;
    let base = null;
    if (s.startsWith(".")) base = resolve(dirname(file), s);
    else if (s === "@bd/mail") base = join(ROOT, "packages/mail/src/index.ts");
    else if (s.startsWith("@bd/mail/"))
      base = join(ROOT, "packages/mail", s.slice("@bd/mail/".length));
    if (base === null) continue;
    const hit = [
      base,
      `${base}.tsx`,
      `${base}.ts`,
      join(base, "index.ts"),
      join(base, "index.tsx"),
    ].find((p) => existsSync(p) && statSync(p).isFile());
    if (hit) local.push(hit);
  }
  return { local, reactEmail };
}
function closure(file) {
  const seen = new Set();
  let reactEmail = false;
  const walk = (f) => {
    const i = imports(f);
    reactEmail ||= i.reactEmail;
    for (const g of i.local) {
      if (seen.has(g)) continue;
      seen.add(g);
      walk(g);
    }
  };
  walk(file);
  return { seen, reactEmail };
}

await main(async () => {
  const problems = [];
  const local = await launch();
  const b = await browser();
  const { page } = await openDesk(b, local);
  await openMail(page);
  const sample = {
    [S.hl]: "Headline of the check",
    [S.msg]: "Message words of the check.",
    [R.en.wrote]: "Nine banks went offline.",
    [R.en.should]: "Six banks went offline.",
    [R.en.greeting]: "Dear reader of the check,",
    [R.en.signoff]: "The desk of the check",
  };
  const fieldsOf = {
    [S.tp1]: [S.hl, S.msg],
    [S.tp2]: [S.hl, R.en.wrote, R.en.should, S.msg],
    [S.tp3]: [S.hl, S.msg],
    [S.tp4]: [R.en.greeting, S.msg, R.en.signoff],
  };
  for (const [template, labels] of Object.entries(fieldsOf)) {
    await choose(page, "wr", S.tpl, template);
    for (const label of labels) {
      const f = await field(page, "wr", label);
      if ((await f.count()) === 0) {
        problems.push(`${template}: no "${label}" field`);
        continue;
      }
      await f.fill(sample[label]);
    }
    await settle(page, 500);
    const pv = await preview(page);
    const t = pv.text;
    const at = (s) => t.indexOf(s);
    const p = (m) => problems.push(`${template}'s preview: ${m}`);
    if (at("Breaker Delta") < 0) p('no masthead "Breaker Delta"');
    const tags = {
      [S.tp1]: R.en.noticeTag,
      [S.tp2]: R.en.correctionTag,
      [S.tp3]: R.en.announceTag,
    };
    if (template === S.tp4) {
      for (const tg of Object.values(tags)) if (t.includes(tg)) p(`has the label "${tg}"`);
      if (t.includes(sample[S.hl])) p("has a headline");
      const g = at(sample[R.en.greeting]);
      const m = at(sample[S.msg]);
      const s = at(sample[R.en.signoff]);
      if (g < 0 || m < 0 || s < 0 || !(g < m && m < s))
        p("is not greeting, message, sign-off in that order");
    } else {
      if (!t.includes(tags[template])) p(`no label "${tags[template]}"`);
      if (!t.includes(sample[S.hl])) p("no headline");
      if (!t.includes(sample[S.msg])) p("no message");
    }
    if (template === S.tp2) {
      const look = await pv.root.evaluate(
        (root, { wrote, should }) => {
          const leaf = (text) => {
            const hits = [...root.querySelectorAll("*")].filter((e) =>
              (e.innerText || "").includes(text),
            );
            return hits.find((e) => !hits.some((o) => o !== e && e.contains(o))) ?? null;
          };
          const struck = (e) => {
            for (let x = e; x && x !== root.parentElement; x = x.parentElement) {
              if (/line-through/.test(getComputedStyle(x).textDecorationLine)) return true;
              if (["S", "DEL", "STRIKE"].includes(x.tagName)) return true;
            }
            return false;
          };
          const w = leaf(wrote);
          const s = leaf(should);
          return {
            wrote: !!w && struck(w),
            should: !!s && (Number(getComputedStyle(s).fontWeight) || 400) >= 600 && !struck(s),
          };
        },
        { wrote: sample[R.en.wrote], should: sample[R.en.should] },
      );
      if (!look.wrote) p(`"${R.en.wrote}" is not struck through`);
      if (!look.should) p(`"${R.en.should}" is not in bold`);
    }
  }

  // The repository.
  const all = files(ROOT).filter((f) => f.endsWith(".tsx"));
  const byFolder = new Map();
  for (const f of all) {
    const base = f
      .split("/")
      .at(-1)
      .replace(/\.tsx$/, "");
    if (!NAMES.includes(base)) continue;
    const dir = dirname(f);
    if (!byFolder.has(dir)) byFolder.set(dir, new Map());
    byFolder.get(dir).set(base, f);
  }
  const folder = [...byFolder.entries()].find(([, m]) => m.size === 4);
  if (!folder) {
    problems.push(
      `no folder holds Notice.tsx, Correction.tsx, Announcement.tsx and Letter.tsx (found: ${[...byFolder.entries()].map(([d, m]) => `${relative(ROOT, d)}: ${[...m.keys()].join(", ")}`).join("; ") || "none"})`,
    );
  } else {
    const templates = [...folder[1].values()];
    const editions = ["Confirm", "Morning", "Weekly"].map((n) =>
      join(ROOT, `packages/mail/src/${n}.tsx`),
    );
    const closures = [...templates, ...editions].map((f) => ({ f, ...closure(f) }));
    // A React Email file: React JSX (`@jsxImportSource react`, or an import of
    // react or @react-email), in a package that renders with React Email.
    let pkg = folder[0];
    while (pkg !== ROOT && !existsSync(join(pkg, "package.json"))) pkg = dirname(pkg);
    const deps = existsSync(join(pkg, "package.json"))
      ? JSON.stringify(
          JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).dependencies ?? {},
        )
      : "";
    if (!/@react-email\//.test(deps)) {
      problems.push(
        `the templates' package (${relative(ROOT, pkg)}) does not depend on React Email`,
      );
    }
    for (const c of closures.slice(0, 4)) {
      const text = readFileSync(c.f, "utf8");
      const react =
        /@jsxImportSource react\b/.test(text) ||
        /from\s*["'](react|@react-email\/[^"']+)["']/.test(text);
      if (!react) problems.push(`${relative(ROOT, c.f)} is not a React (React Email) file`);
    }
    const own = new Set([...templates, ...editions]);
    const shared = [...closures[0].seen].filter(
      (g) => !own.has(g) && g.endsWith(".tsx") && closures.every((c) => c.seen.has(g)),
    );
    if (shared.length === 0) {
      problems.push("the four templates and the three edition emails share no component file");
    }
  }
  if (problems.length > 0) fail(`the four templates:\n- ${problems.join("\n- ")}`);
  return "PASS: Notice, Correction, Announcement and Letter each preview in board 50's layout (masthead, their label, struck and bold correction, a letter without headline), and they are React Email files in one folder sharing components with the three edition emails";
});
