/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskList } from "./DeskList.tsx";

// Board 24's lists: the scan log (a time, a framed badge, a line), the
// summary providers in order, a topic a search found with its actions. A
// long title wraps; each is a state.

export default states(DeskList, {
  default: {
    items: [
      {
        id: "14",
        lead: "14:00",
        title: "Scan",
        badge: "Done",
        lines: ["24 groups scanned, 64 new echoes, 2 summaries written."],
      },
      {
        id: "11",
        lead: "11:00",
        title: "Scan",
        badge: "One source failed",
        lines: [
          "24 groups scanned, 3 new echoes, 0 summaries written.",
          "Did not answer: X key accounts.",
        ],
      },
    ],
  },
  providers: {
    ordered: true,
    items: [
      {
        id: "p1",
        lead: "1",
        title: "Groq",
        badge: "Working",
        lines: ["llama-3.3-70b", "Key: GROQ_API_KEY"],
      },
      {
        id: "p2",
        lead: "2",
        title: "OpenRouter",
        lines: ["free models", "Key: OPENROUTER_API_KEY"],
      },
    ],
  },
  topic: {
    items: [
      {
        id: "t1",
        title: "Chipmaker board ousts its founder CEO",
        lines: ["31 echoes, 6 independent sources, slug chipmaker-board-founder-ceo"],
        actions: [
          { href: "#merge", label: "Merge into another topic" },
          { href: "#split", label: "Split echoes out" },
          { href: "#rename", label: "Rename" },
          { href: "#move", label: "Move one echo" },
        ],
      },
    ],
  },
  long: {
    items: [
      {
        id: "t2",
        title:
          "A topic whose title is long enough to wrap onto a second and a third line on a phone screen",
        lang: "en",
        lines: [
          "https://example.com/a-very-long-address-that-has-no-spaces-and-must-wrap-anywhere",
        ],
      },
    ],
  },
});
