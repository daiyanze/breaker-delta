/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import DeskSetting, { type DeskSettingProps } from "./DeskSetting.island.tsx";

// Board 24's first setting, who can open the desk, with a help line per
// method. The option picked is chosen by the reader, so it is a starting
// prop; the names' and lines' lengths set where the row wraps, so each
// language is a state (ADR 0020, section 12).

const en: DeskSettingProps = {
  id: "sign-in",
  label: "Who can open the desk",
  note: "Pick what fits where this instance runs. Nothing here is fixed: the official instance happens to use Cloudflare Access.",
  value: "local",
  options: [
    {
      value: "local",
      label: "Only this machine, no sign-in",
      help: "Nobody signs in: the desk opens only in a browser on the computer it runs on. Set DESK_SIGN_IN=local in the configuration.",
    },
    {
      value: "password",
      label: "A password",
      help: "Editors type one shared password, kept in the configuration and never stored by the site. Set DESK_SIGN_IN=password and DESK_PASSWORD.",
    },
    {
      value: "access",
      label: "Cloudflare Access",
      help: "Cloudflare Access signs editors in, and the desk lets in the addresses listed in DESK_EDITORS. Set DESK_SIGN_IN=access, DESK_ACCESS_TEAM and DESK_ACCESS_AUD.",
    },
    {
      value: "proxy",
      label: "A sign-in proxy (OIDC or a trusted header)",
      help: "Your sign-in proxy signs editors in and passes who they are in a header, and the desk lets in the names listed in DESK_EDITORS. Set DESK_SIGN_IN=proxy and DESK_PROXY_SECRET.",
    },
  ],
};

export default states(DeskSetting, {
  default: en,
  proxy: { ...en, value: "proxy" },
  "no-note": { id: "sign-in", label: en.label, value: "access", options: en.options },
  zh: {
    id: "sign-in",
    label: "谁能打开编辑台",
    note: "按这个实例部署的位置来选，没有哪一种是固定的；官方实例恰好用的是 Cloudflare Access。",
    value: "access",
    options: [
      {
        value: "local",
        label: "仅本机，无需登录",
        help: "无需登录：编辑台只能在运行它的那台电脑上的浏览器里打开。在配置里设 DESK_SIGN_IN=local。",
      },
      {
        value: "password",
        label: "密码",
        help: "编辑共用一个密码，密码写在配置里，站点不会保存。在配置里设 DESK_SIGN_IN=password 和 DESK_PASSWORD。",
      },
      {
        value: "access",
        label: "Cloudflare Access",
        help: "由 Cloudflare Access 负责登录，编辑台只放行 DESK_EDITORS 里列出的地址。在配置里设 DESK_SIGN_IN=access、DESK_ACCESS_TEAM 和 DESK_ACCESS_AUD。",
      },
      {
        value: "proxy",
        label: "登录代理（OIDC 或受信任的请求头）",
        help: "由你的登录代理负责登录，并在请求头里告诉编辑台是谁；编辑台只放行 DESK_EDITORS 里列出的人。在配置里设 DESK_SIGN_IN=proxy 和 DESK_PROXY_SECRET。",
      },
    ],
  },
  ja: {
    id: "sign-in",
    label: "デスクを開ける人",
    note: "このインスタンスの設置場所に合わせて選びます。固定の方式はなく、公式インスタンスがたまたま Cloudflare Access を使っているだけです。",
    value: "password",
    options: [
      {
        value: "local",
        label: "このマシンのみ（ログイン不要）",
        help: "ログインはありません。デスクは、動作しているコンピューターのブラウザーからのみ開けます。設定で DESK_SIGN_IN=local を指定します。",
      },
      {
        value: "password",
        label: "パスワード",
        help: "編集者は共通のパスワードを入力します。パスワードは設定ファイルにあり、サイトには保存されません。設定で DESK_SIGN_IN=password と DESK_PASSWORD を指定します。",
      },
      {
        value: "access",
        label: "Cloudflare Access",
        help: "Cloudflare Access がログインを担当し、DESK_EDITORS に記載されたアドレスだけがデスクに入れます。設定で DESK_SIGN_IN=access、DESK_ACCESS_TEAM、DESK_ACCESS_AUD を指定します。",
      },
      {
        value: "proxy",
        label: "認証プロキシ（OIDC または信頼済みヘッダー）",
        help: "認証プロキシがログインを担当し、ヘッダーでユーザーを伝えます。DESK_EDITORS に記載された人だけがデスクに入れます。設定で DESK_SIGN_IN=proxy と DESK_PROXY_SECRET を指定します。",
      },
    ],
  },
});
