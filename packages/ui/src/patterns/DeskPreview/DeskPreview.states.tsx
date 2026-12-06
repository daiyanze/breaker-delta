/** @jsxImportSource preact */
import { Notice } from "../../primitives/index.ts";
import { states } from "../../runtime/index.ts";
import { TicketStub } from "../TicketStub/TicketStub.tsx";
import { DeskPreview, type DeskPreviewProps } from "./DeskPreview.tsx";

// The step before a public change is sent: a correction note drawn as the
// topic page's Notice, and an overruled verdict drawn as its ticket stub.

const correction: DeskPreviewProps = {
  title: "How it will look in public",
  note: "Publishing clears the cache at once and adds a line to the Changes page.",
  action: "/admin/tab/correction",
  fields: [{ name: "note", value: "The outage report count now reads “more than 500”." }],
  button: "Publish the correction",
  back: { href: "/admin?tab=corrections", label: "Change it" },
  children: (
    <Notice
      correction={{
        title: "Corrected Dec 4, 14:20",
        text: {
          lang: "en",
          text: "The outage report count now reads “more than 500”. Version 1 said 5,000.",
        },
        kept: "The original stays beside it.",
      }}
    />
  ),
};

export default states(DeskPreview, {
  default: correction,
  verdict: {
    ...correction,
    note: "The verdict is confirmed with your reason; the track record shows it at once.",
    button: "Publish the verdict",
    back: { href: "/admin?tab=verdicts", label: "Change it" },
    children: (
      <TicketStub
        size="large"
        criterion={{
          lang: "en",
          text: "Another national security agency issues a similar warning.",
        }}
        stamp={{ kind: "miss", label: "Miss" }}
        reason={{ lang: "en", text: "No second agency agreed within 14 days." }}
        note="Ruled by the desk, Dec 4"
      />
    ),
  },
});
