/**
 * The confirmation email (#81, double opt-in): sent at once when the form
 * stores an address that waits for confirmation, and again on "send a new
 * link". Not queued: the reader is waiting for it on the page that said
 * "check your email". It goes over the transport the settings choose
 * (#157); a send that fails is not retried, and the reader can ask again.
 *
 * The message: `confirmEmail` (`mail.ts`, #143) in the reader's language,
 * with the link `/confirm?token=`, good for `pendingDeleteHours`, and the unsubscribe link.
 */
import type { Language, Settings } from "@bd/contracts";
import type { MailOutcome, MailTransport } from "@bd/ports";
import { makeConfirmToken, makeSubscriberToken } from "../confirm-link.ts";
import { confirmEmail } from "../mail.ts";
import { MAIL_STRINGS } from "../mail-strings.ts";

/** One address waiting for confirmation. */
export interface PendingReader {
  id: string;
  email: string;
  lang: Language;
  tokenKey: string;
}

export interface ConfirmMailDeps {
  /** The transport for these settings; null when mail cannot go out. */
  transport: (settings: Settings) => MailTransport | null;
  /** Signs the links (`SUBSCRIBE_SECRET`). */
  secret: string;
  /** The site's origin, where the links go. */
  origin: string;
}

/** Sends the confirmation email; resolves to what became of it. */
export async function sendConfirmMail(
  reader: PendingReader,
  settings: Settings,
  now: number,
  deps: ConfirmMailDeps,
): Promise<MailOutcome | null> {
  const transport = settings.mailFromAddress === "" ? null : deps.transport(settings);
  if (transport === null) return null;
  const confirm = await makeConfirmToken(deps.secret, reader.id, now);
  const manage = await makeSubscriberToken(deps.secret, reader.id, reader.tokenKey);
  const unsubscribeHref = `${deps.origin}/unsubscribe?token=${encodeURIComponent(manage)}`;
  const mail = await confirmEmail({
    lang: reader.lang,
    siteName: settings.siteName,
    origin: deps.origin,
    unsubscribeHref,
    href: `${deps.origin}/confirm?token=${encodeURIComponent(confirm)}`,
    hours: settings.pendingDeleteHours,
  });
  try {
    return await transport.send({
      from: { email: settings.mailFromAddress, name: settings.mailFromName || settings.siteName },
      to: reader.email,
      subject: MAIL_STRINGS[reader.lang].subject,
      html: mail.html,
      text: mail.text,
      headers: { "List-Unsubscribe": `<${unsubscribeHref}>` },
    });
  } finally {
    await transport.close();
  }
}
