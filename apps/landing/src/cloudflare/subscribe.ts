/**
 * The footer's form on Cloudflare (ADR 0026, section 5; #487): each beat's
 * pipeline is reached over the service binding its entry names
 * (`bindings.subscriptions`), bd-pipeline's `SubscriptionsEntrypoint`, by
 * RPC, as bd-web does (ADR 0010). A missing binding (a preview binds none)
 * means the post cannot be passed on: "could not save".
 */
import type { Beat } from "../core/beats.ts";
import type { Subscribe, SubscribeAsk } from "../core/subscribe.ts";

/** The one method of the `Subscriptions` port (`@bd/ports`) the form needs. */
export interface SubscribeBinding {
  subscribe(request: SubscribeAsk): Promise<{ kind: "sent" | "invalid" | "refused" }>;
}

/** The Worker's subscriptions bindings, by name. */
export type SubscriptionBindings = Readonly<Record<string, unknown>>;

const isBinding = (value: unknown): value is SubscribeBinding =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { subscribe?: unknown }).subscribe === "function";

export function cloudflareSubscribe(env: SubscriptionBindings): Subscribe {
  return async (beat: Beat, ask) => {
    const binding = env[beat.bindings.subscriptions];
    if (!isBinding(binding)) return null;
    const result = await binding.subscribe(ask);
    return result.kind;
  };
}
