/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { SourceMembers, type SourceMembersProps } from "./SourceMembers.tsx";

// The `busy` fixtures' official blogs (board 22 draws twelve feeds), a group
// of two, long names, and each language's band text (ADR 0020, section 12).
// The names are the sources' own and stay as they are.

const BLOGS = [
  "OpenAI news",
  "Google DeepMind blog",
  "Google Research blog",
  "Hugging Face blog",
  "Mistral AI news",
  "NVIDIA blog",
  "AWS machine learning blog",
  "GitHub blog, AI and ML",
  "Microsoft Research",
  "BAIR blog",
  "LangChain blog",
  "The Keyword",
];

const EN: SourceMembersProps = {
  id: "inside",
  name: "Who is inside",
  note: "12 names, read as one source.",
  members: BLOGS,
};

export default states(SourceMembers, {
  default: EN,
  few: {
    ...EN,
    note: "2 names, read as one source.",
    members: ["Technology", "Artificial intelligence"],
  },
  long: {
    ...EN,
    note: "4 names, read as one source.",
    members: [
      "The engineering blog of a university's computational linguistics and machine learning research group",
      "Interpretabilityandalignmentresearchnotesfromthesafetyteam",
      "Hugging Face blog",
      "NVIDIA blog",
    ],
  },
  zh: { ...EN, name: "里面有谁", note: "共 12 个，算作一个来源。" },
  ja: { ...EN, name: "中にいるのは", note: "12 件、1 つの情報源として数えます。" },
});
