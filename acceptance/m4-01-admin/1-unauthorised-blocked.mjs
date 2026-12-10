// Criterion: "Unauthorised access is blocked."
//
// Real surface, with the sign-in method left at its default, "this machine
// only" (ADR 0011), which needs no configuration:
// 1. `bun run local`: the desk (/admin) opens for a request from this
//    machine, so there is a desk to block.
// 2. The same local site refuses the desk to a request that a proxy on this
//    machine forwarded for another computer (Forwarded / X-Forwarded-For).
// 3. bd-web's Cloudflare adapter, which never runs on the editor's machine,
//    refuses every desk request, read or write, also when the request
//    claims to come from 127.0.0.1 through its URL or headers.
// "Refuses" means 401 or 403, or a redirect; a 404 is not accepted, since it
// cannot be told apart from a desk that does not exist.
import { spawnSync } from "node:child_process";
import { launch } from "./launch.mjs";

const failures = [];
const blocked = (status) => status === 401 || status === 403 || (status >= 300 && status < 400);

const local = await launch();
try {
  const open = await fetch(`${local.site}/admin`, { redirect: "manual" });
  const html = await open.text();
  if (open.status !== 200 || !/^text\/html/.test(open.headers.get("content-type") ?? "")) {
    failures.push(
      `local: GET /admin from this machine gave ${open.status}, not the desk (200 HTML)`,
    );
  } else if (!/<html/i.test(html)) {
    failures.push("local: GET /admin from this machine gave no HTML page");
  }

  const forwarded = [
    { "x-forwarded-for": "203.0.113.7" },
    { forwarded: "for=203.0.113.7;proto=https" },
  ];
  for (const headers of forwarded) {
    for (const method of ["GET", "POST"]) {
      const res = await fetch(`${local.site}/admin`, {
        method,
        headers:
          method === "POST"
            ? { ...headers, "content-type": "application/x-www-form-urlencoded" }
            : headers,
        body: method === "POST" ? "action=noop" : undefined,
        redirect: "manual",
      });
      await res.arrayBuffer();
      if (!blocked(res.status)) {
        failures.push(
          `local: ${method} /admin forwarded for another computer (${Object.keys(headers)[0]}) gave ${res.status}, not refused`,
        );
      }
    }
  }
} finally {
  await local.stop();
}

const spoof = {
  "cf-connecting-ip": "127.0.0.1",
  "x-forwarded-for": "127.0.0.1",
  "x-real-ip": "127.0.0.1",
};
const requests = [];
for (const origin of ["https://bd.test", "http://127.0.0.1:8788", "http://localhost:8788"]) {
  for (const headers of [{}, spoof]) {
    const label = headers === spoof ? " (headers claim 127.0.0.1)" : "";
    requests.push({ url: `${origin}/admin`, headers, label });
    requests.push({ url: `${origin}/admin/`, headers, label });
    requests.push({
      method: "POST",
      url: `${origin}/admin`,
      headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
      body: "action=noop",
      label,
    });
  }
}
const probe = spawnSync(
  "bun",
  [
    "acceptance/m4-01-admin/worker-probe.mjs",
    JSON.stringify({ env: { READ_SOURCE: "fixtures" }, requests }),
  ],
  { encoding: "utf8" },
);
if (probe.status !== 0) {
  failures.push(`worker probe failed to run:\n${probe.stderr}`);
} else {
  const results = JSON.parse(probe.stdout.trim().split("\n").pop());
  for (const r of results) {
    if (!blocked(r.status))
      failures.push(`cloudflare: ${r.method} ${r.url}${r.label} gave ${r.status}, not refused`);
  }
}

if (failures.length > 0) {
  console.error(
    `FAIL: unauthorised access to the desk is not blocked:\n- ${failures.join("\n- ")}`,
  );
  process.exit(1);
}
console.log(
  "PASS: the desk opens from this machine, and refuses forwarded requests locally and every request (spoofed 127.0.0.1 included) on the Cloudflare adapter",
);
