---
title: 動かす。
summary: ダウンロードしたファイル一つで、自分のパソコンで Breaker Delta を動かす。
updated: 2026-12-11
nav: 動かす
group: self-hosting
order: 20
---

## 二つの動かし方

Breaker Delta は同じコードを二か所で動かせます。

- **自分のパソコンで**（ローカルモード）：一つのプログラムがパイプラインとサイトを動かします。パイプラインはソースを読んで SQLite データベースに保存し、サイトは見つけたものを表示します。クラウドのアカウントは要りません。このページで説明するのはこちらです。
- **Cloudflare で**：自分のアカウントに Worker 二つ、D1 データベース、R2 バケットを置きます。[Cloudflare へのデプロイ](cloudflare.md)を参照してください。

ほかの人も読めるサーバーで動かすこと、そして最初の起動からアップグレードまでの流れは、[セルフホスト](self-hosting.md)を見てください。

動き出したら、[デスク](desk.md)で設定をし、[設定](settings.md)で変えられる項目を確かめ、[モデル](models.md)で要約を誰が書くかを決めます。

## ダウンロードして起動する

[Releases ページ](https://github.com/daiyanze/breakerdelta/releases)の各リリースには、システムごとのファイルが付いています。いちばん新しいものを使ってください（v1.0.0 と v1.1.0 は出したあとで記録したので、ファイルは付いていません）。

- `breakerdelta-macos-arm64.tar.gz`：Apple シリコンの Mac。
- `breakerdelta-linux-x64.tar.gz`：Linux。
- `breakerdelta-windows-x64.tar.gz`：Windows。

どれも単独で動くプログラムが一つ入っていて、ほかに何もインストールする必要はありません。展開してターミナルから起動します。

```sh
tar -xzf breakerdelta-macos-arm64.tar.gz
./breakerdelta
```

Windows では中のプログラムは `breakerdelta.exe` です。Windows 10 以降の PowerShell には `tar` があります。

macOS 版には署名がありません。ブラウザーでダウンロードしたあと macOS が開くのを拒んだら、一度だけ隔離フラグを外します：`xattr -d com.apple.quarantine ./breakerdelta`。

## 起動するもの

プログラムはそれぞれの場所を表示します。

- **サイト**：http://127.0.0.1:8788。
- **デスク**：http://127.0.0.1:8788/admin。同じパソコンから開くならパスワードは要りません。
- **パイプライン**：http://127.0.0.1:8787。`/health` で前回の実行の状態がわかります。

どちらも 127.0.0.1 でだけ待ち受けるので、同じネットワークのほかのマシンからは届きません。Ctrl+C でプログラムが止まります。実行中の処理があれば終わるまで待ち、もう一度 Ctrl+C を押すとすぐに止まります。

最初の実行は、デスクでの設定が終わるのを待ちます。デスクを開ける人、サイトの名前、要約を書くもの、読むソース、そして最初のスキャンです。そのあとは既定で 60 分ごとに実行します（設定 `runIntervalMinutes`）。一面は実行が波を見つけるにつれて埋まっていき、最初の実行が終わるまでは空です。

## データの置き場所

ダウンロードしたプログラムはデータをユーザーのデータフォルダーに置くので、どのフォルダーから起動しても再起動後に残ります。

- macOS：`~/Library/Application Support/breakerdelta`
- Linux：`$XDG_DATA_HOME/breakerdelta`、なければ `~/.local/share/breakerdelta`
- Windows：`%LOCALAPPDATA%\breakerdelta`

改名前のバージョンはフォルダー名が `breaker-delta` でした。そのフォルダーがあって `breakerdelta` がなければ、プログラムはそのまま使い続けます。

`BD_DATA_DIR` でほかの場所にできます。このフォルダーには `content.db`（サイトが表示する内容）、`private.sqlite`（メールの購読者名簿）、`keys.env`（キー、本人だけが読める）、描いた共有カードが入ります。`keys.env` を消すと、送信済みの購読リンクがすべて使えなくなります。最初からやり直すには、プログラムを止めてからフォルダーを消します。

## アップグレード

1. Ctrl+C でプログラムを止め、終了を待ちます。
2. データフォルダーを安全な場所にコピーします。アップグレードはデータベースに追加するだけですが、古い版は新しいデータベースでは試されていないので、このコピーが元に戻す手段になります。
3. 新しいリリースを展開して、古いプログラムを置き換えます。
4. 同じデータフォルダーで、これまでどおり起動します。データベースに足りない分を適用し、`applied migrations: ...` と記録します。失敗したマイグレーションは巻き戻され、プログラムは止まり、データベースは元のままです。

## ソースから

[Bun](https://bun.sh) と git があれば、クローンから同じものを動かせます。

```sh
git clone https://github.com/daiyanze/breakerdelta.git
cd breakerdelta
bun install
bun run local
```

ソースから動かすと、データは起動したフォルダーの `.bd-data/` に置かれます。`bun run build:local` でダウンロード版と同じプログラムが `dist/breakerdelta` にできます。

## 環境変数

どれも任意で、起動時に一度だけ読みます。

- `BD_DATA_DIR`：データフォルダー。
- `BD_PORT`（8787）と `BD_WEB_PORT`（8788）：パイプラインとサイトのポート。
- `BD_SOURCES`：`fixtures` にすると、ネットワークのかわりに各ソースの録画済みサンプルを読みます。
- `MODEL_DRIVER`：`fake` にすると、`[fake]` の印が付いた文章を書く偽のモデルを使います。
- `READ_SOURCE`：`fixtures` にすると、サイトが組み込みのサンプルデータを表示します。自分の実行がまだ何も見つけていなくても、すべてのページを見られます。
- `BD_BRIDGE_COMMAND`：モデルブリッジが動かすエージェント。[モデル](models.md)を参照してください。
- 各プロバイダーのキー。`apiKeyRef` が示す名前で、たとえば `GROQ_API_KEY`。
- `PROBE_TOKEN`：パイプラインの `/__tick`（すぐに実行を始める）を、`Authorization: Bearer <token>` 付きのリクエストに開きます。
- `REPORT_TOKEN`：同じように `/__report`（実行回数、モデルの使用量、未対応のアラート）を開きます。
- `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASSWORD`：メールサーバー。`keys.env` からも読みます。メールが送られるのは、設定で `mailDelivery` を `smtp` にし、`mailFromAddress` を入れてからです。
- `ALERT_EMAIL`：メールが有効になったあと、アラートを送る先。

使えない値があると、プログラムは終了コード 2 で止まり、理由を一行で示します。

## うまくいかないとき

- **一面が空。** まだ実行が終わっていないか、設定が済んでいないか、前回の実行で波が見つからなかったかです。パイプラインの `/health` で前回の実行がわかります。
- **`Failed to start server. Is port 8788 in use?`** 別のコピーがまだ動いています。それを止めるか、別のポートで起動します：`BD_PORT=9787 BD_WEB_PORT=9788 ./breakerdelta`。
- **実行が `failed` で終わる。** あるステップが 3 回続けて失敗しました（設定 `stepMaxAttempts`）。その時間枠はもう実行せず、次の枠を実行します。デスクの「スキャン」タブにどのステップかが出ます。
- **話題も波もない。** エコーを話題にまとめるモデルがありません。デスクの「設定」タブにそう出ます。[モデル](models.md)を参照してください。
- **`stored settings are invalid`。** 設定のどれかが範囲外です。デスクの「設定」タブで元の値に戻します。
