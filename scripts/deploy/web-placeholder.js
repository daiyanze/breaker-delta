// A stand-in bd-web for the first deploy on a new account (#94,
// docs/deploy-cloudflare.md, step 5). bd-pipeline binds bd-web (SITE) and
// bd-web binds bd-pipeline (CARDS, DESK), and Cloudflare refuses a binding to
// a Worker the account does not have, so neither can go first. This Worker
// has no bindings: deploy it as bd-web, then deploy bd-pipeline, then the
// real bd-web over it. It exports the entrypoint bd-pipeline names.
import { WorkerEntrypoint } from "cloudflare:workers";

export class SiteCacheEntrypoint extends WorkerEntrypoint {
  purge() {
    return { purged: 0 };
  }
}

export default {
  fetch() {
    return new Response("bd-web is being set up", { status: 503 });
  },
};
