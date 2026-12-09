/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskMail, type DeskMailProps } from "./DeskMail.tsx";

// Board 49's Mail tab with board 52's fields. The template picked, the
// language tab and the method are chosen by the editor, so they are
// starting props; what the server says after an action (held, a person
// found, a delete asked, an add done, the domain checked) is a state each
// (ADR 0020, section 12). Addresses are example.org's.

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const base: DeskMailProps = {
  next: {
    title: "The next edition",
    note: "Editions are written from the edition’s data at the moment they are sent. Nobody composes them.",
    when: "The morning edition, tomorrow at 08:00",
    to: "To 1,284 people. Asia/Tokyo time.",
    held: false,
    preview: { action: "/admin/mail/edition", lang: "en", label: "Preview" },
    test: { action: "/admin", fields: { tab: "mail", ask: "test" }, label: "Send me a test" },
    hold: { action: "/admin/tab/mail/hold", label: "Hold this edition" },
    small:
      "A held edition is skipped, not delayed: the next one goes out as usual, and the hold is recorded below.",
  },
  write: {
    title: "Write an email",
    note: "For things subscribers need to hear from you: an outage, a mistake in an email already sent, a change to the service, an announcement. The editions still write themselves.",
    composer: {
      id: "mail",
      action: "/admin/tab/mail/send",
      testAction: "/admin/tab/mail/test",
      previewUrl: "/admin/tab/mail/preview",
      text: {
        template: "Template",
        to: "To",
        subject: "Subject",
        languages: "Languages",
        toolbar: "Formatting",
        bold: "Bold",
        link: "Link",
        list: "List",
        linkPrompt: "The address the link goes to",
        preview: "Preview, as it will arrive",
        previewTitle: "Preview, as it will arrive",
        send: "Send to {n} people",
        test: "Send me a test",
        testTo: "Send the test to",
        testGo: "Send the test",
        cancel: "Cancel",
        confirm: "Send this email to {n} people now? A sent email cannot be recalled.",
        confirmYes: "Yes, send it",
        missing: "Fill in {fields} before sending.",
        notes: [
          "A template fixes the layout, so a hand-written email looks like the editions. You fill in words only.",
        ],
      },
      templates: [
        {
          name: "notice",
          label: "Notice",
          description: "Something went wrong or will be down.",
          fields: ["headline", "message", "buttonLabel", "buttonHref"],
          required: ["headline", "message"],
        },
        {
          name: "correction",
          label: "Correction",
          description: "An email we sent was wrong.",
          fields: ["headline", "wrote", "should", "message", "buttonLabel", "buttonHref"],
          required: ["headline", "wrote", "should"],
        },
        {
          name: "announcement",
          label: "Announcement",
          description: "Something new or changing.",
          fields: ["headline", "message", "buttonLabel", "buttonHref"],
          required: ["headline", "message"],
        },
        {
          name: "letter",
          label: "Letter",
          description: "Words only, no headline block.",
          fields: ["greeting", "message", "signoff"],
          required: ["message"],
        },
      ],
      fields: {
        headline: "Headline",
        message: "Message",
        buttonLabel: "Button label, optional",
        buttonHref: "Button link",
        wrote: "We wrote",
        should: "It should say",
        greeting: "Greeting",
        signoff: "Sign-off",
      },
      audiences: [
        {
          value: "all",
          label: "Everyone who confirmed: {n} people",
          total: 1696,
          byLang: { en: 1402, zh: 201, ja: 93 },
        },
        {
          value: "morning",
          label: "Morning edition only: {n} people",
          total: 1284,
          byLang: { en: 1060, zh: 151, ja: 73 },
        },
        {
          value: "weekly",
          label: "Weekly edition only: {n} people",
          total: 412,
          byLang: { en: 342, zh: 50, ja: 20 },
        },
      ],
      languages: [
        { lang: "en", label: "English, {n} people" },
        { lang: "zh", label: "中文, {n} people" },
        { lang: "ja", label: "日本語, {n} people" },
      ],
    },
  },
  delivery: {
    title: "Delivery",
    note: "How email leaves this installation. Pick one; the rest of Breaker Delta does not care which.",
    action: "/admin/tab/mail/delivery",
    version: "1",
    method: {
      label: "Send with",
      value: "smtp",
      options: [
        { value: "cloudflare", label: "Cloudflare Email Sending" },
        { value: "smtp", label: "An SMTP server" },
        { value: "off", label: "Off: no email, the subscribe form is hidden" },
      ],
    },
    fromName: { label: "From name", value: "Breaker Delta" },
    fromAddress: { label: "From address", value: "desk@example.org" },
    replyTo: { label: "Replies go to", value: "" },
    time: { label: "Daily edition at", value: "08:00" },
    weekday: {
      label: "Weekly edition on",
      value: "1",
      options: DAYS.map((d, i) => ({ value: String((i + 1) % 7), label: d })),
    },
    zone: { label: "Time zone", value: "Asia/Tokyo", options: ["Asia/Tokyo", "Europe/London"] },
    smtp: {
      title: "SMTP, from the configuration",
      lines: [
        { label: "Host", value: "smtp.example.org" },
        { label: "Port", value: "587" },
        { label: "User name", value: "desk" },
        { label: "Password", value: "set" },
      ],
      note: "These are set in the configuration, never in the settings, and the password is never shown.",
    },
    domain: {
      label: "Domain check",
      lines: [{ text: "Not checked yet.", ok: null }],
      button: { label: "Check again", action: "/admin/tab/mail/check" },
    },
    small:
      "With “An SMTP server”, four more fields appear: host, port, user name and password. If a check fails, the line turns red and says which DNS record to add.",
    save: "Save delivery settings",
  },
  sends: {
    title: "Recent sends",
    note: "One line per edition, newest first. Failed means the delivery service refused it and we will retry; bounced means the address does not work.",
    heads: ["Edition", "Sent", "To", "Delivered", "Failed", "Bounced", "State"],
    rows: [
      {
        cells: [
          "Notice: The morning edition went out twice",
          "Jan 7, 20:00",
          "4",
          "4",
          "0",
          "0",
          "Sent",
        ],
        held: false,
      },
      {
        cells: ["The morning edition", "Jan 7, 08:00", "0", "0", "0", "0", "Held by the desk"],
        held: true,
      },
      {
        cells: ["The morning edition", "Jan 6, 08:00", "1,284", "1,270", "14", "0", "Retrying 14"],
        held: false,
      },
      {
        cells: ["The weekly edition", "Jan 5, 08:00", "412", "411", "0", "1", "Sent"],
        held: false,
      },
    ],
    empty: "Nothing sent yet.",
  },
  subscribers: {
    title: "Subscribers",
    note: "Counts, one person at a time, and a way to add people by hand.",
    counts: [
      { number: "1,284", label: "get the morning edition" },
      { number: "412", label: "get the weekly edition" },
      { number: "37", label: "have not confirmed yet" },
      { number: "5", label: "paused after 3 bounces" },
    ],
    find: {
      action: "/admin/tab/mail/find",
      label: "Find one person by email address",
      button: "Find",
      value: "",
    },
    exportList: { action: "/admin/tab/mail/export", label: "Export the whole list as CSV" },
    add: {
      title: "Add people by hand",
      note: "For readers who could not get through the form: a confirmation email that never arrived, a mail filter, someone who asked you directly.",
      form: {
        id: "mail-add",
        action: "/admin/tab/mail/add",
        text: {
          emails: "Email addresses, one per line",
          edition: "Edition",
          language: "Email language",
          how: "How to add them",
          button: "Add {n} people",
          asked: "Each of these people asked to be added",
          note: "Up to 200 addresses at a time. Addresses already on the list are skipped and listed.",
        },
        editions: [
          { value: "morning", label: "The morning edition" },
          { value: "weekly", label: "The weekly edition" },
        ],
        languages: [
          { value: "en", label: "English" },
          { value: "zh", label: "中文" },
          { value: "ja", label: "日本語" },
        ],
        hows: [
          {
            value: "confirm",
            label: "Send each a confirmation email",
            help: "They join when they open the link. The safe choice.",
          },
          {
            value: "confirmed",
            label: "Add as confirmed, without an email",
            help: "Only for people who asked you to.",
          },
        ],
      },
    },
  },
};

const person: DeskMailProps["subscribers"]["person"] = {
  email: "reader@example.org",
  line: "The morning edition, in English. Subscribed and confirmed Nov 3. Added by the desk: this-machine, Nov 3. Last delivered Jan 7, 08:00. No bounces.",
  id: "sub-1",
  export: { action: "/admin/tab/mail/export-person", label: "Export this person’s data" },
  delete: { action: "/admin/tab/mail/delete", label: "Delete this person" },
  note: "Delete asks once more before it acts, removes the address at once and writes a line to the history with the time but not the address.",
};

/**
 * Each state's composer gets its own id, so on the catalog's sheet, where
 * every state is one page, each posts its preview into its own frame (#466).
 */
const ownComposer = (all: Record<string, DeskMailProps>) =>
  Object.fromEntries(
    Object.entries(all).map(([name, props]) => [
      name,
      {
        ...props,
        write: { ...props.write, composer: { ...props.write.composer, id: `mail-${name}` } },
      },
    ]),
  );

export default states(
  DeskMail,
  ownComposer({
    default: base,
    held: {
      ...base,
      next: {
        ...base.next,
        held: true,
        hold: { action: "/admin/tab/mail/release", label: "Release" },
        notice: { text: "This edition is held. It will be skipped.", alert: false },
      },
    },
    test: {
      ...base,
      next: {
        ...base.next,
        asking: {
          action: "/admin/tab/mail/test-edition",
          label: "Send the test to",
          go: "Send the test",
          cancel: { href: "/admin?tab=mail", label: "Cancel" },
        },
      },
    },
    found: {
      ...base,
      delivery: {
        ...base.delivery,
        domain: {
          ...base.delivery.domain,
          lines: [
            {
              text: "SPF fails: add a TXT record at example.org with v=spf1 include:_spf.example.org ~all",
              ok: false,
            },
            { text: "DKIM is not checked: set MAIL_DKIM_SELECTOR to check it.", ok: null },
            { text: "DMARC passes", ok: true },
          ],
          checked: "Checked today at 07:55",
        },
      },
      subscribers: {
        ...base.subscribers,
        find: { ...base.subscribers.find, value: person.email },
        person,
      },
    },
    paused: {
      ...base,
      subscribers: {
        ...base.subscribers,
        find: { ...base.subscribers.find, value: person.email },
        person: {
          ...person,
          line: "The morning edition, in English. Subscribed and confirmed Nov 3. Last delivered Jan 7, 08:00. Paused after 3 bounces.",
          resume: { action: "/admin/tab/mail/resume", label: "Resume sending" },
        },
      },
    },
    "delete-asked": {
      ...base,
      subscribers: {
        ...base.subscribers,
        ask: {
          text: "Delete this person? The address is removed at once and cannot be brought back.",
          action: "/admin/tab/mail/delete",
          id: "sub-1",
          yes: "Yes, delete",
          cancel: { href: "/admin?tab=mail", label: "Cancel" },
        },
      },
    },
    added: {
      ...base,
      subscribers: {
        ...base.subscribers,
        add: {
          ...base.subscribers.add,
          notice: { text: "197 added.", alert: false },
          lists: [
            {
              label: "Already on the list, skipped:",
              items: ["old1@example.org", "old2@example.org", "old3@example.org"],
            },
          ],
        },
      },
    },
    "no-sends": { ...base, sends: { ...base.sends, rows: [] } },
    unavailable: {
      ...base,
      unavailable: "Mail is not available on this installation: it has no list of readers.",
    },
  }),
);
