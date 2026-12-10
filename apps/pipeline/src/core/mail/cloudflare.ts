/**
 * Cloudflare Email Sending (beta) as a `MailTransport` (#157, ADR 0012),
 * over the Worker's `send_email` binding, typed here by the part this uses
 * so the core needs no Cloudflare types.
 *
 * What its documentation says about bounces (read 2026-12-06,
 * developers.cloudflare.com/email-service/): `send()` reports only whether
 * the message was accepted. A recipient on the account's suppression list
 * (after an earlier hard bounce or complaint) is refused at once with
 * `E_RECIPIENT_SUPPRESSED`: that is a bounce here. Every other bounce comes
 * later, as a `message.bounced` event (`bounce.type` hard or soft) through
 * an event subscription on a Cloudflare Queue, set up per sending domain in
 * the dashboard, delivered at least once (dedupe on `eventId`). Consuming
 * that queue is the Cloudflare adapter's, with the binding and the domain
 * (#82); until then, later bounces are not counted on Cloudflare.
 */
import type { MailOutcome, MailTransport, OutgoingMail } from "@bd/ports";

/** The part of the `send_email` binding this uses. */
export interface EmailSendingBinding {
  send(message: {
    from: { email: string; name: string };
    to: string;
    subject: string;
    html: string;
    text: string;
    headers: Record<string, string>;
  }): Promise<{ messageId: string }>;
}

/** Refusals that will not change by trying again: the address is suppressed. */
const BOUNCE = new Set(["E_RECIPIENT_SUPPRESSED"]);

export function cloudflareTransport(binding: EmailSendingBinding): MailTransport {
  return {
    name: "cloudflare",
    async send(mail: OutgoingMail): Promise<MailOutcome> {
      try {
        await binding.send({
          from: mail.from,
          to: mail.to,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          headers: { ...mail.headers },
        });
        return { kind: "sent" };
      } catch (err) {
        const code = (err as { code?: unknown }).code;
        const error = typeof code === "string" && /^E_[A-Z_]+$/.test(code) ? code : "send failed";
        return BOUNCE.has(error) ? { kind: "bounced", error } : { kind: "retry", error };
      }
    },
    async close() {},
  };
}
