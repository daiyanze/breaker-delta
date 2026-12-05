// A stand-in for the Cloudflare API, for one brand-new account: no D1
// database, no R2 bucket, no Worker, no secret. Wrangler talks to it through
// CLOUDFLARE_API_BASE_URL, so the guide's own wrangler commands run for real
// with no network. It keeps what they create and refuses what the real API
// refuses on a new account: a binding to a D1 database, an R2 bucket or a
// Worker that does not exist in the account.

import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";

const now = () => new Date().toISOString();

export function startFakeCloudflare(accountId) {
  const state = {
    accountId,
    subdomain: "new-account",
    d1: [], // { uuid, name, created_at, sql: [] }
    r2: [], // { name, creation_date }
    scripts: {}, // name -> { metadata, modules: {name: {type, text}}, versions, secrets: {}, crons: [] }
    assets: {}, // script -> manifest
    requests: [],
    refused: [],
  };

  const ok = (result, extra = {}) =>
    Response.json({ success: true, errors: [], messages: [], result, ...extra });
  const err = (status, code, message) => {
    if (code !== 10007 && code !== 7404 && code !== 10006) state.refused.push(message);
    return Response.json(
      { success: false, errors: [{ code, message }], messages: [], result: null },
      { status },
    );
  };
  const page = (items) =>
    ok(items, {
      result_info: { page: 1, per_page: 1000, count: items.length, total_count: items.length },
    });

  const findDb = (idOrName) => state.d1.find((d) => d.uuid === idOrName || d.name === idOrName);
  const dbInfo = (d) => ({
    uuid: d.uuid,
    name: d.name,
    created_at: d.created_at,
    version: "production",
    num_tables: 0,
    file_size: 0,
    running_in_region: "WNAM",
  });

  /** Each D1 database is a real SQLite database in memory. */
  function runQuery(db, sql, params = []) {
    db.sql.push(sql);
    const one = sql.trim().replace(/;\s*$/, "");
    let results = [];
    if (!one.includes(";")) {
      results = db.sqlite.query(one).all(...(params ?? []));
    } else {
      db.sqlite.run(sql);
    }
    return {
      results,
      success: true,
      meta: { duration: 1, changes: 0, rows_read: 0, rows_written: 0, served_by: "fake" },
    };
  }

  function checkBindings(name, metadata) {
    for (const b of metadata.bindings ?? []) {
      if (b.type === "d1" && !findDb(b.id)) {
        return `binding ${b.name} of ${name}: D1 database ${b.id} does not exist in this account`;
      }
      if (b.type === "r2_bucket" && !state.r2.some((r) => r.name === b.bucket_name)) {
        return `binding ${b.name} of ${name}: R2 bucket ${b.bucket_name} does not exist in this account`;
      }
      if (b.type === "service" && b.service !== name && !state.scripts[b.service]) {
        return `binding ${b.name} of ${name}: Worker ${b.service} does not exist in this account`;
      }
    }
    return null;
  }

  /** The parts of a multipart body, with the content type each part was sent with. */
  async function parts(req) {
    const boundary = (req.headers.get("content-type") ?? "").match(/boundary="?([^";]+)"?/)?.[1];
    const bytes = Buffer.from(await req.arrayBuffer());
    const out = [];
    const sep = Buffer.from(`--${boundary}`);
    let at = bytes.indexOf(sep);
    while (at !== -1) {
      const start = at + sep.length;
      if (bytes.subarray(start, start + 2).toString() === "--") break;
      const next = bytes.indexOf(sep, start);
      if (next === -1) break;
      const part = bytes.subarray(start + 2, next - 2); // past CRLF, before CRLF
      const split = part.indexOf("\r\n\r\n");
      const head = part.subarray(0, split).toString();
      const body = part.subarray(split + 4);
      const name = head.match(/name="([^"]*)"/)?.[1] ?? "";
      const filename = head.match(/filename="([^"]*)"/)?.[1];
      const type = head.match(/content-type:\s*([^\r\n]+)/i)?.[1] ?? "";
      out.push({ name, filename, type, bytes: new Uint8Array(body) });
      at = next;
    }
    return out;
  }

  async function upload(name, req) {
    const form = await parts(req);
    const meta = form.find((x) => x.name === "metadata");
    const metadata = JSON.parse(meta ? Buffer.from(meta.bytes).toString() : "{}");
    const refused = checkBindings(name, metadata);
    if (refused) return err(400, 10143, refused);
    const modules = {};
    for (const x of form) {
      if (x.name === "metadata") continue;
      modules[x.filename || x.name] = { type: x.type, bytes: x.bytes };
    }
    const prev = state.scripts[name];
    const id = randomUUID();
    const script = {
      metadata,
      modules,
      secrets: prev?.secrets ?? {},
      crons: prev?.crons ?? [],
      versionId: id,
      deployed: prev?.deployed ?? false,
      subdomainEnabled: prev?.subdomainEnabled ?? false,
    };
    // `keep_bindings: ["secret_text", ...]` keeps secrets set before.
    for (const b of metadata.bindings ?? []) {
      if (b.type === "secret_text") script.secrets[b.name] = b.text;
    }
    state.scripts[name] = script;
    return script;
  }

  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const u = new URL(req.url);
      const p = u.pathname.replace(/^\/client\/v4/, "").replace(/\/$/, "");
      const m = req.method;
      state.requests.push(`${m} ${p}`);
      const acc = `/accounts/${accountId}`;

      if (p === "/user/tokens/verify") return ok({ id: "fake", status: "active" });
      if (p === "/user") return ok({ id: "u", email: "new-account@example.test" });
      if (p === "/memberships")
        return page([{ id: "m", account: { id: accountId, name: "New account" } }]);
      if (p === "/accounts") return page([{ id: accountId, name: "New account" }]);
      if (p.startsWith("/accounts/") && !p.startsWith(acc))
        return err(403, 10000, `Authentication error: not account ${p.split("/")[2]}`);
      if (p === acc) return ok({ id: accountId, name: "New account" });

      // ------------------------------------------------------------ D1
      if (p === `${acc}/d1/database`) {
        if (m === "POST") {
          const { name } = await req.json();
          if (findDb(name)) return err(400, 7502, `A database with name ${name} already exists`);
          const db = {
            uuid: randomUUID(),
            name,
            created_at: now(),
            sql: [],
            sqlite: new Database(":memory:"),
          };
          state.d1.push(db);
          return ok({ ...dbInfo(db), created_in_region: "WNAM" });
        }
        const want = u.searchParams.get("name");
        return page(state.d1.filter((d) => !want || d.name === want).map(dbInfo));
      }
      const dq = p.match(new RegExp(`^${acc}/d1/database/([^/]+)(?:/(\\w+))?$`));
      if (dq) {
        const db = findDb(decodeURIComponent(dq[1]));
        if (!db) return err(404, 7404, `The database ${dq[1]} could not be found`);
        if (!dq[2]) {
          if (m === "DELETE") {
            state.d1 = state.d1.filter((d) => d !== db);
            return ok(null);
          }
          return ok(dbInfo(db));
        }
        if (dq[2] === "query" || dq[2] === "raw") {
          const body = await req.json();
          const list = Array.isArray(body) ? body : body.batch ? body.batch : [body];
          let out;
          try {
            out = list.map((q) => runQuery(db, q.sql, q.params));
          } catch (e) {
            return err(400, 7500, `${e.message}: SQLITE_ERROR`);
          }
          if (dq[2] === "raw")
            return ok(
              out.map((r) => ({
                ...r,
                results: {
                  columns: Object.keys(r.results[0] ?? {}),
                  rows: r.results.map((x) => Object.values(x)),
                },
              })),
            );
          return ok(out);
        }
        if (dq[2] === "import") {
          const body = await req.json();
          if (body.action === "init")
            return ok({
              success: true,
              upload_url: `${u.origin}/__upload/${db.uuid}`,
              filename: "f",
            });
          if (body.action === "ingest" || body.action === "poll") {
            return ok({
              success: true,
              status: "complete",
              type: "import",
              at_bookmark: "b",
              result: { num_queries: 1, final_bookmark: "b", meta: {} },
              messages: [],
              errors: [],
            });
          }
        }
        return err(400, 7400, `unsupported D1 action ${dq[2]}`);
      }
      const up = p.match(/^\/__upload\/(.+)$/);
      if (up) {
        const db = findDb(up[1]);
        if (db) runQuery(db, await req.text());
        return new Response("", { status: 200, headers: { etag: '"x"' } });
      }

      // ------------------------------------------------------------ R2
      if (p === `${acc}/r2/buckets`) {
        if (m === "POST") {
          const { name } = await req.json();
          if (state.r2.some((r) => r.name === name))
            return err(409, 10004, `The bucket you tried to create already exists`);
          const b = { name, creation_date: now(), location: "WNAM", storage_class: "Standard" };
          state.r2.push(b);
          return ok(b);
        }
        return ok({ buckets: state.r2 });
      }
      const rb = p.match(new RegExp(`^${acc}/r2/buckets/([^/]+)$`));
      if (rb) {
        const b = state.r2.find((r) => r.name === decodeURIComponent(rb[1]));
        if (!b) return err(404, 10006, `The specified bucket does not exist`);
        if (m === "DELETE") {
          state.r2 = state.r2.filter((r) => r !== b);
          return ok({});
        }
        return ok(b);
      }

      // ------------------------------------------------------- Workers
      if (p === `${acc}/workers/subdomain`) return ok({ subdomain: state.subdomain });
      if (p === `${acc}/workers/scripts` || p === `${acc}/workers/workers`)
        return page(Object.keys(state.scripts).map((id) => ({ id, name: id })));
      if (p === `${acc}/workers/assets/upload` || p.startsWith(`${acc}/workers/assets/upload`))
        return ok({ jwt: "assets-complete-jwt" });

      const wk = p.match(new RegExp(`^${acc}/workers/workers/([^/]+)$`));
      if (wk) {
        const s = state.scripts[decodeURIComponent(wk[1])];
        if (!s) return err(404, 10007, `This Worker does not exist on your account.`);
        if (m === "PATCH") {
          const body = await req.json();
          if (body.previews_base_config) s.previewsBaseConfig = body.previews_base_config;
          if (body.subdomain) s.subdomainEnabled = body.subdomain.enabled ?? s.subdomainEnabled;
        }
        return ok({
          id: wk[1],
          name: wk[1],
          subdomain: {
            enabled: s.subdomainEnabled ?? false,
            previews_enabled: s.previewsEnabled ?? false,
          },
          previews_base_config: s.previewsBaseConfig ?? {},
        });
      }
      const ws = p.match(new RegExp(`^${acc}/workers/(?:scripts|services)/([^/]+)(/.*)?$`));
      if (ws) {
        const name = decodeURIComponent(ws[1]);
        const rest = (ws[2] ?? "").replace(/^\/environments\/production/, "");
        const script = state.scripts[name];
        const missing = () => err(404, 10007, `This Worker does not exist on your account.`);

        if (rest === "/assets-upload-session") {
          const body = await req.json();
          state.assets[name] = body.manifest;
          return ok({ jwt: "assets-complete-jwt", buckets: [] });
        }
        if ((rest === "" || rest === "/versions") && (m === "PUT" || m === "POST")) {
          const s = await upload(name, req);
          if (s instanceof Response) return s;
          if (rest === "") s.deployed = true;
          return ok({
            id: name,
            etag: "e",
            deployment_id: s.versionId,
            startup_time_ms: 1,
            handlers: ["fetch", "scheduled"],
            ...(rest === "/versions"
              ? {
                  id: s.versionId,
                  number: 1,
                  resources: {
                    script: { etag: "e", handlers: ["fetch", "scheduled"] },
                    bindings: [],
                  },
                }
              : {}),
          });
        }
        if (rest === "" && m === "DELETE") {
          delete state.scripts[name];
          return ok(null);
        }
        if (rest === "" && m === "GET") {
          if (!script) return missing();
          return ok({
            id: name,
            default_environment: { environment: "production", script: { id: name, tag: "t" } },
          });
        }
        if (!script) {
          if (rest.startsWith("/secrets") && m === "PUT") {
            // `wrangler secret put` before the first deploy creates a draft Worker.
            state.scripts[name] = {
              metadata: { bindings: [] },
              modules: {},
              secrets: {},
              crons: [],
              versionId: randomUUID(),
              deployed: false,
              draft: true,
            };
          } else if (
            m === "GET" &&
            /^\/(deployments|versions|schedules|subdomain|settings|script-settings|routes)/.test(
              rest.replace(/\?.*/, ""),
            )
          ) {
            return missing();
          } else if (rest !== "/subdomain") {
            return missing();
          }
        }
        const s = state.scripts[name];
        if (rest === "/secrets" || rest === "/secrets-bulk") {
          if (m === "PUT" || m === "PATCH") {
            const body = await req.json();
            const list = Array.isArray(body) ? body : body.secrets ? body.secrets : [body];
            for (const x of list) if (x?.name) s.secrets[x.name] = x.text;
            return ok(list.map((x) => ({ name: x.name, type: "secret_text" })));
          }
          return ok(Object.keys(s.secrets).map((n) => ({ name: n, type: "secret_text" })));
        }
        if (rest.startsWith("/secrets/")) {
          const n = decodeURIComponent(rest.slice(9));
          if (m === "DELETE") delete s.secrets[n];
          return ok(null);
        }
        if (rest === "/schedules") {
          if (m === "PUT") {
            const body = await req.json();
            s.crons = body.map((x) => x.cron);
            return ok({ schedules: body });
          }
          return ok({ schedules: s.crons.map((cron) => ({ cron })) });
        }
        if (rest === "/subdomain") {
          if (!s) return missing();
          if (m === "POST") {
            const body = await req.json();
            s.subdomainEnabled = body.enabled;
            s.previewsEnabled = body.previews_enabled;
          }
          return ok({ enabled: s.subdomainEnabled, previews_enabled: s.previewsEnabled ?? false });
        }
        if (rest === "/deployments") {
          if (m === "POST") {
            s.deployed = true;
            return ok({
              id: randomUUID(),
              versions: [{ version_id: s.versionId, percentage: 100 }],
            });
          }
          return ok({
            deployments: s.deployed
              ? [
                  {
                    id: "d",
                    versions: [{ version_id: s.versionId, percentage: 100 }],
                    created_on: now(),
                    source: "wrangler",
                  },
                ]
              : [],
          });
        }
        if (rest.startsWith("/versions")) {
          return ok({
            items: [{ id: s.versionId, number: 1, metadata: { source: "wrangler" } }],
            id: s.versionId,
            resources: { bindings: s.metadata.bindings ?? [], script: { etag: "e" } },
            metadata: {},
          });
        }
        if (rest === "/settings" || rest === "/script-settings") {
          if (m === "PATCH") return ok(await req.json().catch(() => ({})));
          return ok({
            bindings: s.metadata.bindings ?? [],
            compatibility_date: s.metadata.compatibility_date,
            logpush: false,
            tail_consumers: [],
            observability: s.metadata.observability ?? null,
          });
        }
        if (rest === "/routes" || rest.startsWith("/routes")) return ok([]);
        if (rest === "/references") return ok({});
        return err(400, 9999, `fake API: unsupported ${m} ${p}`);
      }
      if (p.match(new RegExp(`^${acc}/workers/domains/records`))) return ok([]);
      if (p === "/zones") return page([]);
      return err(400, 9999, `fake API: unsupported ${m} ${p}`);
    },
  });

  return {
    url: `http://127.0.0.1:${server.port}/client/v4`,
    state,
    stop: () => server.stop(true),
  };
}
