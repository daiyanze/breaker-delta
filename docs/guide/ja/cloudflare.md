---
title: Cloudflare へのデプロイ。
summary: 自分の Cloudflare アカウントで、二つの Worker として Breaker Delta を動かす。
updated: 2026-12-11
order: 24
---

## できあがるもの

パイプライン（`bd-pipeline`）とサイト（`bd-web`）が二つの Worker として動き、D1 データベースと R2 バケットを使います。動くコードはパソコンのプログラムと同じです。

## 始める前に

- **Workers Paid プランの Cloudflare アカウント。** 一回の実行は無料プランのサブリクエスト、CPU 時間、データベース書き込みの上限に収まりません。しかもそれはデプロイのときではなく、失敗した実行でわかります。お金をかけずに動かすなら、[パソコンのプログラム](running.md)を使ってください。
- **R2 を有効にする**：ダッシュボードで一度 R2 を開き、プランに同意します。
- **`workers.dev` のサブドメイン**：一度 Workers & Pages を開いて選びます。
- **git** と [Bun](https://bun.sh)。

以下のコマンドはすべてクローンのルートで実行します。

## 1. コードを取得してサインインする

```sh
git clone https://github.com/daiyanze/breaker-delta.git
cd breaker-delta
bun install
bun x --bun wrangler login
bun x --bun wrangler whoami
```

変更を残したい、または GitHub Actions からデプロイしたいなら、先にリポジトリをフォークします。ブラウザーのないマシンでは、Workers Admin、D1 Edit、Workers R2 Storage Edit、Account Settings Read の権限を持つアカウント API トークンを作り、`login` のかわりに `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を設定します。

## 2. データベースとバケットを作る

```sh
bun x --bun wrangler d1 create bd-content
bun x --bun wrangler r2 bucket create bd-blobs
bun x --bun wrangler d1 list --json | bun scripts/use-database.ts
```

`d1 create` が設定ファイルにデータベースを足すか尋ねたら、no と答えます。最後の行が、両方の Worker の `wrangler.jsonc` にデータベースの ID を書き込みます。この変更は自分のフォークにだけ残します。

## 3. テーブルを作る

```sh
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
```

## 4. 二つの Worker をデプロイする

二つの Worker は互いにバインドしていて、Cloudflare はまだない Worker へのバインドを拒むので、最初のデプロイではまず仮のサイトを置きます。

```sh
bun x --bun wrangler deploy scripts/deploy/web-placeholder.js --name bd-web --compatibility-date 2026-11-01
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

仮のサイトはアカウントごとに一度だけ必要です。パイプラインは 15 分ごとに実行の時刻かを確かめるので、最初の実行は 15 分以内に始まります。`https://bd-pipeline.<subdomain>.workers.dev/health` で確かめてから、`https://bd-web.<subdomain>.workers.dev/` を開きます。

## 5. デスクを開く

Cloudflare では、デスクの既定のサインインでは誰も入れません。いちばん簡単なのはパスワードです。

```sh
(cd apps/web && bun x --bun wrangler secret put DESK_SIGN_IN)
(cd apps/web && bun x --bun wrangler secret put DESK_PASSWORD)
```

最初のプロンプトに `password`、二つ目に長いパスワードを入力します。ほかの方法は[デスク](desk.md)のページにあります。そのあと `/admin` を開いて最初の設定を済ませます。

## 6. モデルを用意する

まとめは、アカウントの無料枠の Workers AI で、キーなしにすでに動いています。要約には、パイプラインのシークレットとしてキーを少なくとも一つ設定します。

```sh
(cd apps/pipeline && bun x --bun wrangler secret put GEMINI_API_KEY)
```

チェーンとほかのキーは[モデル](models.md)で説明しています。

## 任意のシークレット

それぞれ、`Authorization: Bearer <value>` 付きのリクエストにパイプラインの経路を一つ開きます。

- `PROBE_TOKEN`：`/__tick`（すぐに実行を始める）と `/__probe`（各ソースに届くか）。
- `REPORT_TOKEN`：`/__report`、実行回数、モデルの使用量、未対応のアラート。

`apps/pipeline` で `bun x --bun wrangler secret put <name>` として設定します。

## メール

以下を済ませるまで、メールは送られず、購読フォームも受け付けられません。コマンドは `apps/pipeline` で実行します。

まず、購読者名簿のための非公開データベースを作り、その ID を `apps/pipeline/wrangler.jsonc` の `PRIVATE_DB` に書き、テーブルを作ります。

```sh
bun x --bun wrangler d1 create bd-private
bun x --bun wrangler d1 migrations apply bd-private --remote
```

次に、購読リンクに署名するシークレットを一度だけ（新しくすると送信済みのリンクがすべて使えなくなります）、そしてアラートの送り先を設定します。

```sh
openssl rand -base64 32 | bun x --bun wrangler secret put SUBSCRIBE_SECRET
bun x --bun wrangler secret put ALERT_EMAIL
```

それから：

1. Cloudflare の Email Sending で送信ドメインを検証し、`"send_email": [{ "name": "EMAIL" }]` を `apps/pipeline/wrangler.jsonc` に足し、そこの `SITE_ORIGIN` をサイトの公開アドレスにします。
2. パイプラインをもう一度デプロイします。デスクの設定で `mailDelivery` を `cloudflare` に、`mailFromAddress` を検証したドメインのアドレスにします。
3. 自分のアドレスで購読し、メールが届くか確かめます。

## 更新する

```sh
git pull
bun install
(cd apps/pipeline && bun x --bun wrangler d1 migrations apply bd-content --remote)
(cd apps/pipeline && bun x --bun wrangler deploy)
(cd apps/web && bun x --bun wrangler deploy)
```

マイグレーションはテーブル、列、インデックスを足すだけなので、新しいコードをデプロイする前に適用しても、動いている Worker はそのまま働きます。`git pull` が `wrangler.jsonc` で衝突を報告したら、自分のデータベースの ID を残します。

## 自分のドメイン

同じアカウントのドメインなら、`apps/web/wrangler.jsonc` にルートを足し（たとえば `"routes": [{ "pattern": "news.example.com", "custom_domain": true }]`）、`bd-web` をデプロイし直します。それから `apps/pipeline/wrangler.jsonc` の `SITE_ORIGIN` を新しいアドレスにして `bd-pipeline` をデプロイすると、メールのリンクがそれを使います。

## うまくいかないとき

- **パイプラインの最初のデプロイで `Worker bd-web does not exist`**：仮のサイト、つまり手順 4 の一行目をデプロイします。
- **`database ... could not be found`**：設定がまだほかのアカウントのデータベースを指しています。手順 2 の最後の行を実行します。
- **サイトが 503「bd-web is being set up」を返す**：仮のサイトがまだ置かれています。`apps/web` をデプロイします。
- **波がなく、`/health` に `lastRun` もない**：まだ実行が終わっていません。次の 15 分区切りを待つか、`PROBE_TOKEN` を設定して `/__tick` を呼びます。
- **`stored settings are invalid`**：設定のどれかが範囲外です。デスクで元の値に戻します。
