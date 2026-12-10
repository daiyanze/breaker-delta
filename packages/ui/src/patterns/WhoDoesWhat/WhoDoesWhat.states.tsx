/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { WhoDoesWhat } from "./WhoDoesWhat.tsx";

// Board 09's lists and the site's Chinese and Japanese for them. The lists'
// length sets the box's height, so long text and each language are states
// (ADR 0020, section 12); so is a side without its line.
export default states(WhoDoesWhat, {
  default: {
    id: "who",
    anchor: "who",
    name: "Who does what?",
    note: "The model only writes. Whether something is a wave is never its call.",
    model: {
      title: "A model wrote",
      items: [
        "The topic name",
        "The summary and its translations",
        "The wording of the 14-day test",
      ],
    },
    code: {
      title: "Code decided",
      items: [
        "That this is a wave",
        "Its height and its rank",
        "When the test was locked and when it is due",
      ],
      note: "Every echo on a topic page is a link we actually fetched.",
    },
  },
  long: {
    id: "who",
    name: "Who does what, and who is answerable for it?",
    model: {
      title: "A model wrote, from the echoes it was given and nothing else",
      items: ["One item, https://example.com/a-very-long-path-without-a-single-space-in-it"],
    },
    code: {
      title: "Code decided",
      items: [
        "That this is a wave",
        "Its height and its rank",
        "When the test was locked and when it is due",
        "Which sources count as one",
        "When the wave went flat",
      ],
      note: "A longer line under the list, which wraps onto a second line in a narrow column.",
    },
  },
  zh: {
    id: "who",
    anchor: "who",
    name: "谁做了什么？",
    note: "模型只负责写。是不是浪，从来不由它说了算。",
    model: { title: "模型写的", items: ["话题名称", "摘要及其译文", "14 天复核标准的措辞"] },
    code: {
      title: "代码决定的",
      items: ["这是一个浪", "它的浪高和排名", "复核标准何时锁定、何时到期"],
      note: "话题页上的每条回波，都是我们真正抓取过的链接。",
    },
  },
  ja: {
    id: "who",
    anchor: "who",
    name: "誰が何をする？",
    note: "モデルは書くだけです。波かどうかを決めるのは、決してモデルではありません。",
    model: {
      title: "モデルが書いたもの",
      items: ["話題の名前", "要約とその翻訳", "14 日後の検証基準の文言"],
    },
    code: {
      title: "コードが決めたこと",
      items: ["これが波であること", "その高さと順位", "検証基準を固定した時刻と期限"],
      note: "話題ページのエコーはどれも、実際に取得したリンクです。",
    },
  },
});
