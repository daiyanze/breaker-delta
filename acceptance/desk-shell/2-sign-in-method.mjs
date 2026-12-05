// Criterion: "The sign-in method is one of four (this machine only,
// password, Cloudflare Access, sign-in proxy) and is not hard-coded."
//
// Real surface: `bun run local` is started four times, once with each
// method set in its configuration (DESK_SIGN_IN and what that method
// needs), and the desk is opened in a browser the way that method lets an
// editor in (from this machine; through the password form; with a signed
// Cloudflare Access token, its signing keys answered in process; through
// the proxy's user and secret headers). Each time, the Settings tab's
// option "Who can open the desk" offers exactly the four methods, by their
// approved names, and shows the one the configuration chose. A desk that
// shows the same method whatever the configuration fails.
import { browser, METHOD_KEYS, openDesk, STRINGS, shellProblems, signInOption } from "./desk.mjs";
import { launch, METHODS } from "./launch.mjs";

const s = STRINGS.en;
const four = ["ac1", "ac2", "ac3", "ac4"].map((k) => s[k]);
const failures = [];
const b = await browser();
try {
  for (const method of METHODS) {
    const site = await launch(method);
    try {
      const { context, page } = await openDesk(b, site);
      const shell = await shellProblems(page, "en");
      const option = await signInOption(page, "en");
      if (shell.length > 0 || option === null) {
        failures.push(
          `${method}: ${[...shell, ...(option === null ? [`no option labelled "${s.acL}"`] : [])].join("; ")}`,
        );
      } else {
        const offered = option.options;
        if (offered.length !== 4 || four.some((name) => !offered.includes(name))) {
          failures.push(
            `${method}: the option offers [${offered.join(" | ")}], not the four methods`,
          );
        }
        const shown = await option.selected();
        const want = s[METHOD_KEYS[method]];
        if (shown !== want) {
          failures.push(
            `${method}: configured "${method}", the desk shows "${shown}" (want "${want}")`,
          );
        }
      }
      await context.close();
    } finally {
      await site.stop();
    }
  }
} finally {
  await b.close();
}

if (failures.length > 0) {
  console.error(`FAIL: the desk's sign-in method option:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "PASS: with each of local, password, access and proxy set in configuration, the desk opens and its sign-in option offers exactly the four methods and shows the configured one",
);
