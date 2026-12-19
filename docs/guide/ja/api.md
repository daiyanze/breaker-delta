---
title: 読み取り API。
summary: どのサイトも /api/v1 で出している JSON、フィード、読み取りの制限。
updated: 2026-12-19
nav: 読み取り API
group: reference
order: 30
---

## 何を出しているか

どのサイトも、ページを作るのに使うデータを JSON として `/api/v1` で出しています。読み取り専用です。GET と HEAD にだけ答え、ほかのメソッドには 405 を返します。キーは要りません。

| パス | 中身 |
| --- | --- |
| `/api/v1/board` | いまの号：立っているすべての波（高い順）、今日できた波 |
| `/api/v1/topics/<slug>` | 一つの話題：エコー、各言語の要約、波の履歴 |

slug は話題のページのアドレスの最後の部分です：`/topic/<slug>`。

## 形

答えはページが使う読み取りモデルそのままなので、API とサイトが食い違うことはありません。形はリポジトリの Zod スキーマで、[packages/contracts/src/read.ts](https://github.com/daiyanze/breakerdelta/blob/main/packages/contracts/src/read.ts) にあります。TypeScript の型はそこから推論されます。

API には言語の接頭辞がありません。要約にはサイトが書くすべての言語が付きます。エコーの見出しは情報源が公開したままです。

ボードの波、早期シグナル、トピックには `event` が付きます。トピックを radar のイベントとして見たもので、コードが計算します。`state` は `echo`（エコー）、`resonance`（共鳴）、`wave`（波）、`ebb`（引き潮）、`closed`（終了）のいずれかです。`early` は早期スコア（0〜100）、`heat` はいまの熱量、`leadHours` は最初に見つけてから最初の主要メディアが報じるまでの時間、`toWaveHours` は波になるまでの時間、`rising` は波が参加者を速く増やしているかどうかです。サイトの設定 `waveAlgorithm` が `radar` になるまでは `null` です。`radar` では、早期シグナルは共鳴中のトピックで、早期スコアの高い順に並びます。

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

## MCP

どのサイトも `/mcp` で MCP サーバーとしても動きます。チャットや IDE のエージェントは、ページを取得する代わりにツールで読めます。読み取り専用でキーは不要、API と同じ制限に数えられます。

```json
{
  "mcpServers": {
    "breaker-delta": {
      "type": "http",
      "url": "https://ai-tech.breakerdelta.com/mcp"
    }
  }
}
```

| ツール | 返すもの |
| --- | --- |
| `get_board` | いま立っている波（高い順）と早期シグナル |
| `get_topic` | slug で一つのトピック：要約と、それを作るエコー |
| `search` | 言葉に合う波、直近 14 日のエコー、ソースグループ |

どのツールも `language` を受け取り、見出し、要約、リンクの言語を決めます。サーバーは MCP 2026-07-28（ハンドシェイクなし：`server/discover` のあと任意のリクエスト）と、`initialize` で始まる以前の版の両方を話します。接続前に知りたいクライアント向けのサーバーカードは `/mcp/server-card` にあります。

## フィードとそのほかのファイル

- `/feed.xml`：新しい波の Atom フィード。言語ごとに一つ（`/zh-hans/feed.xml`、`/ja/feed.xml`）。
- `/llms.txt`：言語モデル向けに、サイトが何で各部分がどこにあるかを書いたもの。
- `/openapi.json`：API の契約。OpenAPI 3.1 で、答えが通るのと同じスキーマから作られます。
- `/.well-known/ai-catalog.json`：これらのファイルを並べた AI Catalog。エージェント向けです。
- `/sitemap.xml` と `/robots.txt`。

どのページも head と `Link` ヘッダーで `llms.txt`、OpenAPI 文書、AI Catalog を示すので、エージェントはどのページに来てもそれらを見つけられます。

API を読まずに波の形成を知りたいなら、メールで購読できます（[追いかける](following.md#the-email)）。
