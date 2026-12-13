---
title: モデル。
summary: エコーをまとめ、要約を書くのは誰か。サイトにモデルを用意する方法。
updated: 2026-12-11
group: self-hosting
order: 23
---

## ここでモデルがすること

言語モデルの仕事は三つあり、それぞれにプロバイダーのチェーンがあります。

- **まとめ**（`assignProviders`）：新しいエコーがどの話題に入るか。これがないと話題ができず、波もできません。
- **要約**（`summarizeProviders`）：各波の要約、その翻訳、そして検証。
- **判定**（`reviewProviders`）：期限を迎えた検証の結果の提案。既定では空です。

話題が波かどうか、波高、順位をモデルが決めることはなく、サイトに出るリンクを書くこともありません。それはすべてコードがします。モデルが取得した文章を見るのは、ツールのない呼び出しの中だけです。

## チェーン

チェーンは順に試すプロバイダーの並びです。一つが失敗するかキーがなければ、次に尋ねます。プロバイダーは OpenAI のチャット API を話すエンドポイントなら何でもかまいません。

```json
{
  "name": "groq",
  "baseUrl": "https://api.groq.com/openai/v1",
  "model": "openai/gpt-oss-120b",
  "apiKeyRef": "GROQ_API_KEY"
}
```

- `name`：要約の横にサイトが出す書き手の名前。
- `baseUrl` と `model`：リクエストの送り先と、使うモデル。
- `apiKeyRef`：キーを入れた環境変数やシークレットの名前。キーそのものは設定に保存しません。

どのプロバイダーにもキーがないチェーンは飛ばされ、デスクの「設定」タブにそう出ます。

## 既定のチェーン

新しくインストールしたサイトはこれで始まります。

- **まとめ**：Workers AI `@cf/openai/gpt-oss-120b`、次に Groq `openai/gpt-oss-120b`、次に DeepSeek `deepseek-flash`。
- **要約**：Gemini `gemini-flash-lite-latest`、次に DeepSeek `deepseek-flash`、次に Groq `openai/gpt-oss-120b`。

Workers AI は Cloudflare では Worker 自身のバインディングで動き、キーは要りません。パソコンでは飛ばされます。ほかは `GROQ_API_KEY`、`GEMINI_API_KEY`、`DEEPSEEK_API_KEY` からキーを読みます。どれかを設定すると、そのプロバイダーがチェーンに加わります。キーが一つもなければ、ローカルのサイトはモデルを呼びません。エコーは集まりますが、話題も波もできません。

無料枠はよく変わります。頼る前に各プロバイダーのコンソールで確かめてください。デスクの「設定」タブの「既定のモデルチェーンを使う」で、これらのチェーンに戻せます。

## キー

パソコンでは、プログラムを起動する環境にキーを置くか、最初の設定で入力します。入力したキーはデータフォルダーの `keys.env` に保存されます。Cloudflare では、パイプラインの Worker のシークレットにします。

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GROQ_API_KEY)
```

キーは自分のプロバイダーのアドレスにしか送られないので、デスクの編集者がチェーンを変えてもほかへは送れません。上の四つ以外のプロバイダーを使うには、サイトを動かしている場所で `BD_PROVIDER_KEYS` を、カンマ区切りの `NAME=host` で設定します。たとえば `BD_PROVIDER_KEYS=OPENROUTER_API_KEY=openrouter.ai`。

## パソコンで自分のエージェントを使う

ローカルのプログラムは小さなブリッジを起動でき、モデルの呼び出しごとにエージェントのコマンドを、ツールを切った状態で一度動かします。API の枠を使わず、キーも要りません。Claude Code の場合：

```sh
BD_BRIDGE_COMMAND='["claude","--print","--tools","","--strict-mcp-config","--setting-sources","","--disable-slash-commands","--no-session-persistence"]' ./breaker-delta
```

これらのフラグのない `claude` コマンドは拒み、確かめようのないほかのコマンドには警告を出します。ログに `model bridge http://127.0.0.1:8789/v1` と出たら、デスクの「設定」タブで両方のチェーンの先頭にブリッジを置きます。

```json
[
  {
    "name": "bridge",
    "baseUrl": "http://127.0.0.1:8789/v1",
    "model": "local-agent"
  }
]
```

120 秒を超えたブリッジの呼び出しは止められます（`BD_BRIDGE_TIMEOUT_SECONDS`）。エージェントに見えるのはプログラムが渡す変数だけで、`BD_BRIDGE_ENV` にカンマ区切りで追加できます。

## ホスト版のサイトに自分のエージェントを使う

Cloudflare のサイトは、要約をパソコンに任せられます。ジョブキューです。`{ "name": "local-agent", "baseUrl": "queue://local", "model": "local" }` を `summarizeProviders` の先頭に置き、パイプラインの Worker にシークレット `BD_JOBS_TOKEN` を設定し、パソコンのクローンで `bun run jobs` を動かします。その環境には、同じトークン、パイプラインのアドレス（`BD_JOBS_URL`）、ブリッジのコマンド、そしてパイプラインが Access の後ろにあるなら Cloudflare Access のサービストークン（`BD_JOBS_ACCESS_ID`、`BD_JOBS_ACCESS_SECRET`）を置きます。ジョブを取りに行くのはパソコンで、ホストのパイプラインがパソコンを呼ぶことはありません。既定で 30 分以内に誰も答えないジョブはチェーンの残りに回ります（設定 `queueFallbackMinutes`）。個人のサブスクリプションをこう使う前に、エージェントの提供元の規約を確かめてください。

同じキューで、新しいエコーの話題へのまとめもできます。同じ項目を `assignProviders` の先頭にも置くと、`bun run jobs` は両方のジョブに答えます。両方のチェーンがキューで始まれば、パソコンが追いついている間、ホストのサイトはモデルの API を呼びません。代わりに時間がかかります。エコーはホストのモデルより 1 回分遅れて話題に入り、波も 1 回分遅れてできます。

Mac では `sh apps/local/launchd/install.sh` で `bun run jobs` を LaunchAgent として入れられます。ログイン時に起動し、止まれば起動し直します。先に上の変数を `~/.config/bd/jobs.env`（`chmod 600`、クローンの外）に書いてください。スクリプトはこのファイルを確かめ、一度ジョブを取りに行ってから起動します。ログは `~/Library/Logs/bd-jobs.log`、外すときは `sh apps/local/launchd/install.sh uninstall` です。Mac がスリープしている間、ジョブは `queueFallbackMinutes` を過ぎるとチェーンの残りに回ります。
