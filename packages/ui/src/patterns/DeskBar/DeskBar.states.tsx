/** @jsxImportSource preact */
import ThemeSwitch from "../../primitives/ThemeSwitch/ThemeSwitch.island.tsx";
import { states } from "../../runtime/index.ts";
import type { DeskBarProps, DeskLanguage } from "./DeskBar.tsx";
import { DeskBar } from "./DeskBar.tsx";

// Board 24's top bar. Its parts wrap, so the account's length and each
// language's words are states; sign-out shows only for the password method,
// so a state leaves it out; the language list opens by a click, so its open
// state is a starting prop (ADR 0020, section 12). The theme switch sits
// after the language switch on every bar, the sign-in page's too (#454).
// The account is sample data.

const languages = (current: string): DeskLanguage[] =>
  [
    { lang: "en", name: "English" },
    { lang: "zh", name: "中文" },
    { lang: "ja", name: "日本語" },
  ].map((l) => ({ ...l, current: l.lang === current }));

const en: DeskBarProps = {
  name: "Breaker Delta",
  sub: "the desk",
  signedIn: "Signed in as editor@example.org",
  language: {
    label: "Desk language",
    action: "/admin/language",
    field: "lang",
    options: languages("en"),
  },
  theme: <ThemeSwitch toDark="Switch to dark mode" toLight="Switch to light mode" />,
  signOut: { action: "/admin/sign-out", label: "Sign out" },
  back: { href: "/", label: "Back to the site" },
};

const { signOut: _none, ...withoutSignOut } = en;
const { sub: _sub, signedIn: _signed, back: _back, ...signInBar } = withoutSignOut;

export default states(DeskBar, {
  default: en,
  "no-sign-out": { ...withoutSignOut, signedIn: "Signed in as this-machine" },
  open: { ...en, open: true },
  // Board 45: the sign-in page's bar, the whole name and the switch only.
  "sign-in": {
    ...signInBar,
    name: "Breaker Delta, the desk",
    language: { ...en.language, label: "Language" },
    plain: true,
  },
  long: {
    ...en,
    signedIn: "Signed in as a.very.long.editor.address.without.a.break@newsroom.example.org",
    open: true,
  },
  zh: {
    ...en,
    sub: "编辑台",
    signedIn: "已登录：editor@example.org",
    language: { ...en.language, label: "编辑台语言", options: languages("zh") },
    theme: <ThemeSwitch toDark="切换到深色模式" toLight="切换到浅色模式" />,
    signOut: { action: "/admin/sign-out", label: "退出登录" },
    back: { href: "/", label: "回到站点" },
  },
  ja: {
    ...en,
    sub: "デスク",
    signedIn: "ログイン中：editor@example.org",
    language: { ...en.language, label: "デスクの表示言語", options: languages("ja") },
    theme: <ThemeSwitch toDark="ダークモードに切り替える" toLight="ライトモードに切り替える" />,
    signOut: { action: "/admin/sign-out", label: "ログアウト" },
    back: { href: "/", label: "サイトに戻る" },
  },
});
