# Use the subscribe form, and see the unsubscribed page's states

**What it is.** The subscribe form at the top of every page's footer (#111,
#145), shown when the site sends email (the `busy` fixture set does; `fresh`
and `quiet` do not). It is an island: it checks the address when the form
is sent, not while the reader types, and while sending the field is
read-only and the button disabled. The answers only the server can give
(sent, already subscribed, could not save) and the unsubscribed page
(`MailAnswer`) belong to the subscription backend (#81), which is not built:
`/subscribe` answers 404 today, and there is no `/unsubscribe` route. Those
are seen in `/_catalog`, `SubscribeForm` and `MailAnswer`.

**How to reach it.** `/` on a `busy` instance, the footer; in a browser.
The states: `/_catalog?theme=light|dark&lang=en&shot=SubscribeForm/<state>`
(`resting`, `sending`, `sent`, `invalid`, `already`, `failed`, `long`,
`zh`, `ja`) and `...&shot=MailAnswer/<state>` (`default`, `long`, `zh`,
`ja`; `zh` and `ja` with `lang=zh` or `lang=ja`).

**Correct looks like:**

- `get /`: the footer holds `<bd-island name="SubscribeForm"`, a form that
  posts to `/subscribe`, its label "One email a day, with the new waves.",
  and an empty `<p class="SubscribeForm-message" ... role="status"></p>`.
- In a browser, with scripts: once the island runs the form has
  `novalidate`. Typing "reader@example" shows nothing. Pressing Subscribe
  stays on the page, posts nothing, keeps "reader@example" in the field,
  marks it `aria-invalid="true"` with a red border and line under it, moves
  the focus to it, and puts the warning icon and "That is not a complete
  email address. Check the part after the @." in the status region, which
  the field names with `aria-describedby`. The accessibility tree reads
  `textbox "One email a day, with the new waves." [invalid]` and `status:
  That is not a complete email address. …`. Typing a whole address does not
  clear the message; the next press does.
- Pressing Subscribe with "reader@example.com": the button turns grey,
  disabled, "Sending…"; the field is read-only and keeps the address. A
  second click and Enter in the field post nothing more: one request,
  `email=reader%40example.com`. Then the browser goes to `/subscribe`
  (404 until #81). Back from there shows the form at rest again: the
  button enabled and reading "Subscribe", the field editable.
- A server's answer comes on a page of its own, its message already in the
  page, which a live region does not read out. So on load of
  `SubscribeForm/failed`, `already` and `invalid` (each catalog state on
  its own, `shot=`), `document.activeElement` is the field, whose
  `aria-describedby` names the message; on `sent` it is the message
  (`p.SubscribeForm-sent-text`); on `resting` and `sending` it is `body`.
- On `SubscribeForm/already`, typing another address over the one answered
  for and pressing "Not arriving? Send the last edition again" posts the
  answered address, `email=reader%40example.com`, not the edited one.
- With scripts off: "reader" and Subscribe stay on the page with the
  browser's own message; the check runs on submit only.
- Every `SubscribeForm` and `MailAnswer` state, in both themes, at 1440 and
  390 wide: no sideways scroll (the `long` states' address breaks). The
  errors are an icon and words in `red`, never colour alone.

**Check it:**

```sh
bun scripts/verify-local.ts up --fixtures busy
bun scripts/verify-local.ts get /
bun scripts/verify-local.ts get "/_catalog?theme=light&lang=en&shot=SubscribeForm/invalid"
bun scripts/verify-local.ts get "/_catalog?theme=dark&lang=en&shot=MailAnswer/default"
# then, in a browser on the printed site URL, the steps above
bun scripts/verify-local.ts down
```

**Edges.** The markup of each state and the address rule:
`packages/ui/src/patterns/SubscribeForm/SubscribeForm.test.tsx` and
`packages/ui/src/patterns/MailAnswer/MailAnswer.test.tsx` (`bun run
check`).
