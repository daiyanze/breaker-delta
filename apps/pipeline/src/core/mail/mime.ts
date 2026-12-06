/**
 * One email as MIME text (RFC 5322, 2045, 2047), for SMTP (#157): UTF-8
 * throughout, a text and an HTML part in `multipart/alternative`, each
 * base64 in lines of 76, so no line is long and none starts with a dot.
 * Header values outside ASCII are encoded words.
 */
import type { OutgoingMail } from "@bd/ports";

const encoder = new TextEncoder();

function base64(text: string): string {
  let bin = "";
  for (const b of encoder.encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Base64 of `text` in lines of 76. */
function base64Lines(text: string): string {
  return (base64(text).match(/.{1,76}/g) ?? []).join("\r\n");
}

/** A header value as is when it is printable ASCII, else as encoded words. */
export function headerValue(value: string): string {
  const flat = value.replace(/[\r\n]+/g, " ");
  if (/^[\x20-\x7e]*$/.test(flat)) return flat;
  // Encoded words of at most 45 bytes of text each, split on characters.
  const words: string[] = [];
  let chunk = "";
  for (const ch of flat) {
    if (encoder.encode(chunk + ch).length > 45) {
      words.push(chunk);
      chunk = "";
    }
    chunk += ch;
  }
  if (chunk !== "") words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${base64(w)}?=`).join("\r\n ");
}

/** `Name <address>`, the name quoted or encoded. */
function mailbox(name: string, email: string): string {
  if (name === "") return `<${email}>`;
  const shown = /^[\x20-\x7e]*$/.test(name)
    ? `"${name.replace(/["\\]/g, "\\$&")}"`
    : headerValue(name);
  return `${shown} <${email}>`;
}

const random = () => crypto.randomUUID().replace(/-/g, "");

export function buildMessage(mail: OutgoingMail, host: string, now = Date.now()): string {
  const boundary = `bd-${random()}`;
  const domain = mail.from.email.split("@")[1] ?? host;
  const headers: [string, string][] = [
    ["From", mailbox(mail.from.name, mail.from.email)],
    ["To", `<${mail.to}>`],
    ["Subject", headerValue(mail.subject)],
    ["Date", new Date(now).toUTCString().replace("GMT", "+0000")],
    ["Message-ID", `<${random()}@${domain}>`],
    ["MIME-Version", "1.0"],
    ...Object.entries(mail.headers).map(([k, v]): [string, string] => [k, headerValue(v)]),
    ["Content-Type", `multipart/alternative; boundary="${boundary}"`],
  ];
  const part = (type: string, body: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(body),
    ].join("\r\n");
  return [
    ...headers.map(([k, v]) => `${k}: ${v}`),
    "",
    part("text/plain", mail.text),
    part("text/html", mail.html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}
