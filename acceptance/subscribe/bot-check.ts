// Helper for 8-bot-check.mjs.
// Criterion: "bot check" (on the subscribe form).
//
// Real surface, local mode (local.ts). The subscribe form is read from the
// footer of a page as served, and posted two ways:
// - as a bot does: at once after reading the page, every text-like field it
//   finds filled in (the address in `email`, a value in any other field a
//   person does not see or leaves empty), hidden fields as served;
// - as a person does: after a wait, only `email` filled in, other visible
//   fields left empty, hidden fields as served.
// The person's address is stored as pending; the bot's is not stored at all.
// Neither post answers with a server error. No field name is assumed but
// `email`, so a honeypot field, a time check or both pass.
import { address, fail, forms, formTo, isSent, withLocal } from "./local.ts";

await withLocal(async (local) => {
  const person = address("person");
  const bot = address("bot");

  const page = await local.get("/privacy");
  const form = formTo(await forms(page.html), "/subscribe");
  if (form === undefined) fail("no form posting to /subscribe in the footer of /privacy");
  const fields: Record<string, string> = {};
  for (const input of form.inputs) {
    if (["submit", "button", "reset", "image", "checkbox", "radio"].includes(input.type)) continue;
    if (input.name === "email") fields.email = bot;
    else if (input.type === "hidden") fields[input.name] = input.value;
    else if (input.type === "url") fields[input.name] = "https://example.org/";
    else fields[input.name] = "Example Reader";
  }
  const botAnswer = await local.post(form.action, fields);
  if (botAnswer.status >= 500) fail(`the bot's post answered ${botAnswer.status}`);

  const human = await local.subscribe(person);
  if (human.status >= 400 || !isSent(human))
    fail(`the person's post answered ${human.status}, not "sent"`);
  const stored = local.row(person);
  if (stored === null) fail("the person's address was not stored");
  if (stored.status !== "pending") fail(`the person's address is stored as ${stored.status}`);
  if (local.row(bot) !== null) fail("the bot's address was stored: no bot check");
  return (
    `The subscribe form stores a person's post (pending) but not a bot's that fills every field at once ` +
    `(bot answer ${botAnswer.status}); fields seen: ${form.inputs.map((i) => `${i.name}:${i.type}`).join(", ")}`
  );
});
