/**
 * The docs' interface strings, one table per language with the same keys.
 * A string the landing page has (`apps/landing/src/core/strings/`) is taken
 * from there word for word. The pages' own text is the Markdown's.
 */
import type { Language } from "@bd/contracts";

const en = {
  "skip.main": "Skip to content",
  "notFound.page": "Not found",
  "notFound.home": "Go to the docs' first page",
  "nav.label": "Main",
  "nav.sections": "Sections",
  "language.menu": "Language: {language}",
  "theme.toDark": "Switch to dark mode",
  "theme.toLight": "Switch to light mode",
  "docs.title": "Breaker Delta docs",
  "docs.updated": "Last updated",
  "docs.untranslated": "This page is not translated yet. It is shown in English.",
  "pages.label": "Pages",
  "pages.menu": "All pages",
  "docs.contents": "On this page",
  "docs.start": "Where to start",
  "docs.steps": "Steps",
  "copy.label": "Copy",
  "copy.copied": "Copied",
  "copy.failed": "Not copied",
  "pager.label": "Previous and next page",
  "pager.prev": "Previous",
  "pager.next": "Next",
  "group.start": "Getting started",
  "group.reading": "Reading",
  "group.self-hosting": "Self-hosting",
  "group.operating": "Running an instance",
} as const;

export type StringKey = keyof typeof en;
type Table = { readonly [K in StringKey]: string };

const zh: Table = {
  "skip.main": "跳到正文",
  "notFound.page": "找不到页面",
  "notFound.home": "去文档首页",
  "nav.label": "主导航",
  "nav.sections": "栏目",
  "language.menu": "语言：{language}",
  "theme.toDark": "切换到深色模式",
  "theme.toLight": "切换到浅色模式",
  "docs.title": "Breaker Delta 文档",
  "docs.updated": "最后更新",
  "docs.untranslated": "这一页还没有翻译，下面显示的是英文原文。",
  "pages.label": "全部页面",
  "pages.menu": "全部页面",
  "docs.contents": "本页内容",
  "docs.start": "从哪里开始",
  "docs.steps": "步骤",
  "copy.label": "复制",
  "copy.copied": "已复制",
  "copy.failed": "未能复制",
  "pager.label": "上一页和下一页",
  "pager.prev": "上一页",
  "pager.next": "下一页",
  "group.start": "开始",
  "group.reading": "读者指南",
  "group.self-hosting": "自部署",
  "group.operating": "运营",
};

const ja: Table = {
  "skip.main": "本文へスキップ",
  "notFound.page": "見つかりません",
  "notFound.home": "ドキュメントの最初のページへ",
  "nav.label": "メイン",
  "nav.sections": "セクション",
  "language.menu": "言語：{language}",
  "theme.toDark": "ダークモードに切り替える",
  "theme.toLight": "ライトモードに切り替える",
  "docs.title": "Breaker Delta ドキュメント",
  "docs.updated": "最終更新",
  "docs.untranslated": "このページはまだ翻訳されていません。英語で表示しています。",
  "pages.label": "すべてのページ",
  "pages.menu": "すべてのページ",
  "docs.contents": "このページの内容",
  "docs.start": "どこから始めるか",
  "docs.steps": "手順",
  "copy.label": "コピー",
  "copy.copied": "コピーしました",
  "copy.failed": "コピーできませんでした",
  "pager.label": "前のページと次のページ",
  "pager.prev": "前へ",
  "pager.next": "次へ",
  "group.start": "はじめに",
  "group.reading": "読む",
  "group.self-hosting": "セルフホスト",
  "group.operating": "運用",
};

export const STRINGS: { readonly [L in Language]: Table } = { en, zh, ja };

/** Each language's name in itself, for the language menu (the landing page's). */
export const LANGUAGE_NAMES: { readonly [L in Language]: string } = {
  en: "English",
  zh: "中文",
  ja: "日本語",
};

/** The product's local name beside the wordmark (the landing page's). */
export const LOCAL_NAMES: {
  readonly [L in Language]?: { readonly text: string; readonly reading?: string };
} = {
  zh: { text: "浪尖" },
  ja: { text: "波頭", reading: "なみがしら" },
};

/** The string `key` in `lang`, with `{name}` filled from `values`. */
export function t(
  lang: Language,
  key: StringKey,
  values: Readonly<Record<string, string>> = {},
): string {
  return STRINGS[lang][key].replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
}
