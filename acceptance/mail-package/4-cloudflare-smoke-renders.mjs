// Criterion 4: the Cloudflare smoke run renders the template in the Workers
// runtime and fails when the render throws.
// Builds both Workers with `wrangler deploy --dry-run` (as CI does), runs
// scripts/cloudflare-smoke.ts and needs it to pass with a line about the
// template. Then makes renderConfirm throw only inside workerd (navigator
// says "Cloudflare-Workers"; under Bun it renders as usual), rebuilds, and
// needs the smoke run to fail. The source is restored afterwards.
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fail, ROOT, run, tail } from "./mail-helpers.mjs";

if (!existsSync(join(ROOT, "packages/mail/src"))) fail("packages/mail/src does not exist");
function walk(dir) {
  let out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const DECL_FN = /(export\s+)?(async\s+)?function\s+renderConfirm\b/;
const DECL_CONST = /(export\s+)?const\s+renderConfirm\b\s*(:(?:[^=]|=>)+?)?=(?!>)/;
const source = walk(join(ROOT, "packages/mail/src")).find((f) => {
  const s = readFileSync(f, "utf8");
  return DECL_FN.test(s) || DECL_CONST.test(s);
});
if (!source) fail("no file under packages/mail/src declares renderConfirm");
if (!readFileSync(join(ROOT, "scripts/cloudflare-smoke.ts"), "utf8"))
  fail("scripts/cloudflare-smoke.ts is missing");

const tmp = mkdtempSync(join(tmpdir(), "onus-mail-smoke-"));
const original = readFileSync(source, "utf8");
const restore = () => {
  if (readFileSync(source, "utf8") !== original) writeFileSync(source, original);
};
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    restore();
    rmSync(tmp, { recursive: true, force: true });
    process.exit(130);
  });
}

function build(app, out) {
  const r = Bun.spawnSync(
    ["bun", "x", "--bun", "wrangler", "deploy", "--dry-run", "--outdir", out],
    {
      cwd: join(ROOT, "apps", app),
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const text = `${r.stdout}${r.stderr}`;
  if (r.exitCode !== 0) throw new Error(`wrangler dry-run of apps/${app} failed:\n${tail(text)}`);
}

const ABOUT = /mail|confirm|email|template/i;
let message = "";
try {
  build("pipeline", join(tmp, "good", "pipeline"));
  build("web", join(tmp, "good", "web"));
  const bundle = readdirSync(join(tmp, "good", "pipeline")).filter((f) => f.endsWith(".js"));
  const size = bundle.reduce((n, f) => n + statSync(join(tmp, "good", "pipeline", f)).size, 0);
  if (
    !bundle.some((f) =>
      readFileSync(join(tmp, "good", "pipeline", f), "utf8").includes("renderConfirm"),
    )
  ) {
    throw new Error(
      "the pipeline Worker's dry-run bundle does not contain renderConfirm (the template is not imported)",
    );
  }

  const good = run([
    "bun",
    "scripts/cloudflare-smoke.ts",
    join(tmp, "good", "pipeline"),
    join(tmp, "good", "web"),
  ]);
  if (good.code !== 0)
    throw new Error(`the smoke run fails on the work as it is:\n${tail(good.out, 25)}`);
  const line = good.out.split("\n").find((l) => /\bPASS\b/.test(l) && ABOUT.test(l));
  if (!line)
    throw new Error(
      `the smoke run passes but no PASS line is about the template:\n${tail(good.out)}`,
    );

  // The mutation: renderConfirm throws in workerd only.
  const guard =
    'if (typeof navigator !== "undefined" && (navigator as any).userAgent === "Cloudflare-Workers") throw new Error("onus mutation: renderConfirm throws in workerd");';
  let mutated;
  if (DECL_FN.test(original)) {
    mutated = original.replace(
      DECL_FN,
      (_, exp = "", asy = "") =>
        `${exp}async function renderConfirm(...__onusArgs: any[]): Promise<any> { ${guard} return (__onusOriginalRenderConfirm as any)(...__onusArgs); }\n${asy}function __onusOriginalRenderConfirm`,
    );
  } else {
    mutated = original.replace(
      DECL_CONST,
      (_, exp = "") =>
        `${exp}const renderConfirm = async (...__onusArgs: any[]): Promise<any> => { ${guard} return (__onusOriginalRenderConfirm as any)(...__onusArgs); };\nconst __onusOriginalRenderConfirm =`,
    );
  }
  writeFileSync(source, mutated);
  build("pipeline", join(tmp, "mutated", "pipeline"));
  const bad = run([
    "bun",
    "scripts/cloudflare-smoke.ts",
    join(tmp, "mutated", "pipeline"),
    join(tmp, "good", "web"),
  ]);
  restore();
  if (bad.code === 0)
    throw new Error("the smoke run still passes when renderConfirm throws in the Workers runtime");
  const failLine = bad.out
    .split("\n")
    .find((l) => /\bFAIL\b/.test(l) && (ABOUT.test(l) || l.includes("onus mutation")));
  if (!failLine && !bad.out.includes("onus mutation")) {
    throw new Error(
      `the smoke run fails when renderConfirm throws, but not on the template:\n${tail(bad.out)}`,
    );
  }
  message = `PASS: the smoke run renders the template in workerd ("${line.trim()}") and fails when renderConfirm throws there; pipeline dry-run bundle ${size} bytes (${relative(ROOT, source)} mutated and restored)`;
} catch (err) {
  restore();
  rmSync(tmp, { recursive: true, force: true });
  fail(err instanceof Error ? err.message : String(err));
}
restore();
rmSync(tmp, { recursive: true, force: true });
console.log(message);
