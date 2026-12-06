/**
 * The transport a delivery method needs (#157, ADR 0012), from the settings
 * and the adapter's secrets and bindings. Null: mail is off, or the method
 * has no credentials or binding here, which counts as off.
 */
import type { Settings } from "@bd/contracts";
import type { MailTransport, TcpConnect } from "@bd/ports";
import { cloudflareTransport, type EmailSendingBinding } from "./cloudflare.ts";
import { smtpConfig, smtpTransport } from "./smtp.ts";

export interface TransportSources {
  /** The secret reader: SMTP's credentials. */
  secret: (name: string) => string | undefined;
  /** TCP for SMTP; absent where the runtime has none. */
  connect?: TcpConnect;
  /** The Worker's `send_email` binding; absent locally. */
  emailBinding?: EmailSendingBinding;
}

export function transportFor(
  settings: Pick<Settings, "mailDelivery">,
  sources: TransportSources,
): MailTransport | null {
  switch (settings.mailDelivery) {
    case "smtp": {
      const config = smtpConfig(sources.secret);
      return config && sources.connect ? smtpTransport(config, sources.connect) : null;
    }
    case "cloudflare":
      return sources.emailBinding ? cloudflareTransport(sources.emailBinding) : null;
    default:
      return null;
  }
}
