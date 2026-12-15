---
title: 読み取り API。
summary: どのサイトも /api/v1 で出している JSON、フィード、読み取りの制限。
updated: 2026-12-13
nav: 読み取り API
group: reference
order: 30
---

## 何を出しているか

どのサイトも、ページを作るのに使うデータを JSON として `/api/v1` で出しています。読み取り専用です。GET と HEAD にだけ答え、ほかのメソッドには 405 を返します。キーは要りません。

| パス | 中身 |
| --- | --- |
| `/api/v1/board` | いまの号：立っているすべての波（高い順）、今日できた波、下がっている波、期限の来た検証と判定済みの検証 |
| `/api/v1/changes` | 最近の変化：波の形成、上昇、要約の更新、訂正、取り下げ、判定、波の消失 |
| `/api/v1/topics/<slug>` | 一つの話題：エコー、各言語の要約、波の履歴、検証 |
| `/api/v1/record` | 的中記録：すべての検証、その判定、的中率 |

slug は話題のページのアドレスの最後の部分です：`/topic/<slug>`。

## 形

答えはページが使う読み取りモデルそのままなので、API とサイトが食い違うことはありません。形はリポジトリの Zod スキーマで、[packages/contracts/src/read.ts](https://github.com/daiyanze/breaker-delta/blob/main/packages/contracts/src/read.ts) にあります。TypeScript の型はそこから推論されます。

API には言語の接頭辞がありません。要約にはサイトが書くすべての言語が付きます。エコーの見出しは情報源が公開したままです。

## エラーと制限

エラーは `error` という一つのフィールドを持つ JSON です：

```json
{
  "error": "not found"
}
```

- **404**：そのパスがない、またはその slug の話題がない。
- **405**：GET と HEAD 以外のメソッド。
- **429**：リクエストが多すぎる。一つのクライアントは既定で毎分 60 回まで（設定 `apiRateLimit`）。答えの `Retry-After` ヘッダーが何秒待つかを示します。Cloudflare ではエッジ全体にもう一つの制限があります。

API は CORS ヘッダーを送らないので、ほかのサイトのページからブラウザで読むことはできません。サーバー、スクリプト、エージェントから読んでください。

## フィードとそのほかのファイル

- `/feed.xml`：新しい波の Atom フィード。言語ごとに一つ（`/zh-hans/feed.xml`、`/ja/feed.xml`）。
- `/llms.txt`：言語モデル向けに、サイトが何で各部分がどこにあるかを書いたもの。
- `/sitemap.xml` と `/robots.txt`。

API を読まずに波の形成を知りたいなら、メールで購読できます（[追いかける](following.md#the-email)）。
