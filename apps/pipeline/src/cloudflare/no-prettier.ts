/**
 * Stands in for `prettier/standalone` and `prettier/plugins/html` in the
 * Worker bundle (wrangler.jsonc `alias`). React Email imports them only to
 * pretty-print HTML (`pretty: true`), which `@bd/mail` never asks for; left
 * in, they add about 300 kB compressed and push the Worker past its size
 * limit. Any call means someone turned pretty-printing on.
 */
export function format(): never {
  throw new Error("prettier is not in the bd-pipeline Worker: render emails without `pretty`");
}

export default {};
