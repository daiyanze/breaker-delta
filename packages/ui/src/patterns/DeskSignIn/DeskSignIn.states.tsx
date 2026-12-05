/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { DeskSignIn, type DeskSignInProps } from "./DeskSignIn.tsx";

// Board 45: one page, by sign-in method and by outcome; only the middle
// changes. Every state the board draws is one here, since each shows other
// parts; a long address and each language's own words wrap differently.
// The addresses, the time and the tries left are sample data.

const PASSWORD = {
  action: "/admin/sign-in",
  field: "password",
  label: "Desk password",
  button: "Open the desk",
};

const FORGOT =
  "Forgot it? The password is set in the configuration file of your installation; there is no reset by email.";

const FORM: DeskSignInProps = {
  title: "Open the desk",
  intro: "The desk is where verdicts, corrections and settings are made. Readers never see it.",
  password: PASSWORD,
  note: FORGOT,
};

const GO = { href: "/admin", text: "Go to the desk" };

export default states(DeskSignIn, {
  default: FORM,
  wrong: {
    ...FORM,
    password: { ...PASSWORD, invalid: true },
    alert: "That password is not right. 4 attempts left before a 15 minute pause.",
  },
  paused: {
    title: "Open the desk",
    password: { ...PASSWORD, paused: true },
    alert: "Too many attempts. Try again at 14:32.",
    note: FORGOT,
  },
  local: {
    title: "Open the desk",
    message: "Opened from this computer. No password is needed.",
    go: GO,
  },
  "local-other": {
    title: "Open the desk",
    message: "The desk only opens on the computer it runs on.",
  },
  access: {
    title: "Open the desk",
    message: ["Signed in through Cloudflare Access as ", "editor@example.com", "."],
    go: GO,
  },
  proxy: {
    title: "Open the desk",
    message: ["Signed in through your proxy as ", "editor", "."],
    go: GO,
  },
  unlisted: {
    title: "Open the desk",
    alert: ["", "editor@example.com", " is not on the list of people who can open the desk."],
    note: "Ask whoever runs this installation to add you in Settings.",
  },
  long: {
    title: "Open the desk",
    alert: [
      "",
      "someone.with.a.rather.long.address.without.a.break@newsroom.example-university.ac.jp",
      " is not on the list of people who can open the desk.",
    ],
    note: "Ask whoever runs this installation to add you in Settings.",
  },
  zh: {
    title: "打开编辑台",
    intro: "编辑台是下结论、发更正、改设置的地方，读者看不到。",
    password: { ...PASSWORD, label: "编辑台密码", button: "打开编辑台", invalid: true },
    alert: "密码不对。还能再试 4 次，之后会暂停 15 分钟。",
    note: "忘了？密码写在这次安装的配置文件里，不能通过邮件重置。",
  },
  ja: {
    title: "デスクを開く",
    intro: "デスクでは判定・訂正・設定を行います。読者には表示されません。",
    password: { ...PASSWORD, label: "デスクのパスワード", button: "デスクを開く", invalid: true },
    alert: "パスワードが違います。あと 4 回間違えると 15 分間入力できなくなります。",
    note: "お忘れですか？パスワードはこの環境の設定ファイルで指定します。メールでの再設定はできません。",
  },
});
