/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskSetup, type DeskSetupProps, DeskSetupStatus } from "./DeskSetup.tsx";

// Board 46 and the looks around it: one step in progress at a time. The
// times are sample data; the strings are design/strings/desk-setup.json's.

const EN: Pick<DeskSetupProps, "title" | "intro" | "cat" | "catLabel" | "note"> = {
  title: "Set up your own Breaker Delta",
  intro:
    "Four steps. Nothing is published until the first scan finishes, and every choice can be changed later in Settings.",
  cat: "Delta the cat will mind the stand once this is done. It takes about five minutes.",
  catLabel: "Delta the cat, walking with its tail straight up",
  note: "If the key fails the test, this step stays open and says why: wrong key, no credit, or the provider did not answer. You can skip summaries and add a key later.",
};

const S1 = {
  state: "done" as const,
  status: "Done",
  title: "Who can open the desk",
  children: <p>Password.</p>,
};
const S3 = {
  state: "todo" as const,
  status: "Not yet",
  title: "Which sources to read",
  children: (
    <p>
      A starter set of 8 source groups is ready. You will be able to switch groups off or add your
      own.
    </p>
  ),
};
const S4 = {
  state: "todo" as const,
  status: "Not yet",
  title: "Run the first scan",
  children: <p>The first scan takes a few minutes. When it ends, your front page is live.</p>,
};

const s2 = (status: preact.JSX.Element) => ({
  state: "now" as const,
  status: "Step 2 of 4",
  title: "Who writes the summaries",
  children: (
    <>
      <p>
        Summaries and the 14-day calls are written by a language model. Headlines are never
        rewritten. Your key stays on this installation.
      </p>
      {status}
    </>
  ),
});

export default states(DeskSetup, {
  default: {
    ...EN,
    steps: [
      S1,
      s2(
        <DeskSetupStatus ok>
          The key works. A test summary came back in 2.1 seconds.
        </DeskSetupStatus>,
      ),
      S3,
      S4,
    ],
  },
  failed: {
    ...EN,
    steps: [
      S1,
      s2(
        <DeskSetupStatus ok={false}>
          The provider refused the key. Check that it is copied whole, then try again.
        </DeskSetupStatus>,
      ),
      S3,
      S4,
    ],
  },
  sources: {
    ...EN,
    steps: [
      S1,
      {
        state: "done",
        status: "Done",
        title: "Who writes the summaries",
        children: <p>Anthropic.</p>,
      },
      { ...S3, state: "now", status: "Step 3 of 4" },
      S4,
    ],
  },
  scanning: {
    ...EN,
    steps: [
      S1,
      {
        state: "done",
        status: "Done",
        title: "Who writes the summaries",
        children: <p>None: no summaries, headlines only</p>,
      },
      { ...S3, state: "done", status: "Done", children: <p>8 of 20 groups on.</p> },
      {
        ...S4,
        state: "now",
        status: "Step 4 of 4",
        children: <p role="status">The first scan is running.</p>,
      },
    ],
  },
  zh: {
    title: "设置你自己的浪尖",
    intro: "一共四步。第一次扫描完成之前不会公开任何内容，每一项之后都能在设置里改。",
    cat: "设置好之后，黑猫 Delta 会替你看着报摊。大约需要五分钟。",
    steps: [
      { state: "done", status: "已完成", title: "谁能打开编辑台", children: <p>密码。</p> },
      {
        state: "now",
        status: "第 2 步，共 4 步",
        title: "谁来写摘要",
        children: <DeskSetupStatus ok>密钥可用。测试摘要在 2.1 秒内返回。</DeskSetupStatus>,
      },
      { state: "todo", status: "未开始", title: "读哪些数据源" },
      { state: "todo", status: "未开始", title: "运行第一次扫描" },
    ],
  },
  ja: {
    title: "あなたの波頭をセットアップ",
    intro:
      "全部で 4 ステップです。最初のスキャンが終わるまで何も公開されません。どの項目も後から設定で変更できます。",
    cat: "セットアップが終われば、猫の Delta が店番をします。所要時間は 5 分ほどです。",
    steps: [
      { state: "done", status: "完了", title: "デスクを開ける人", children: <p>パスワード。</p> },
      { state: "now", status: "ステップ 2（4 中）", title: "要約を書くモデル" },
      { state: "todo", status: "未着手", title: "読み込むソース" },
      { state: "todo", status: "未着手", title: "最初のスキャンを実行" },
    ],
  },
});
