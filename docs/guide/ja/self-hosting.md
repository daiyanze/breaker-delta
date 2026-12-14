---
title: セルフホスト。
summary: 自分の Breaker Delta を動かす。どこで動かすかから、動かし続けることまで。
updated: 2026-12-11
nav: 全体像
group: self-hosting
order: 19
---

## 動かすもの

Breaker Delta のインスタンスは、一つのデータベースを共有する二つの部分でできています。

- **パイプライン**：既定では一時間ごとにソースを巡回し、エコーを話題にまとめ、どの話題が波かを決め、要約を書き、メールを送ります。書き込むのはこれだけです。
- **サイト**：一面、話題のページ、フィード、`/api/v1` の読み取り API、そして `/admin` のデスク。インスタンスの設定はデスクでします。

インスタンスの振る舞いはすべて設定で決まり、デスクで変えられます。ソースのグループを足したいとき以外、コードを変える必要はありません。

## どこで動かすか

- **自分のパソコンで**：ファイルを一つダウンロードして起動します。アカウントも支払いも要りません。パソコンが動いている間だけ動き、サイトは自分だけが見ます。[動かす](running.md)を見てください。
- **自分で管理するサーバーで**：同じファイルを常に動いているマシンに置き、前に Web サーバーを立ててほかの人もサイトを読めるようにします。下の「サーバーで」を見てください。
- **Cloudflare で**：自分のアカウントに二つの Worker、D1 データベース、R2 バケットを置きます。Workers Paid プランが要ります。動かし続ける手間がなく、サイトは最初から公開されます。[Cloudflare へのデプロイ](cloudflare.md)を見てください。

三つとも同じコードと同じデスクで動きます。まずパソコンで始めて、あとで移ることもできます。設定はインスタンスごとに保存されるので、新しいほうでもう一度設定します。

## 手順

1. インスタンスを起動します：[動かす](running.md)か [Cloudflare へのデプロイ](cloudflare.md)。
2. `/admin` のデスクを開き、最初の設定を終えます。デスクを開ける人、サイトの名前、要約を書くモデル、読むソース、そして最初の巡回です。[デスク](desk.md)を見てください。
3. 要約を書くモデルを用意するか、見出しだけで動かします。まとめるのにもモデルが要ります。Cloudflare では Workers AI をキーなしで使います。[モデル](models.md)を見てください。
4. 自分のものにします：次の節の設定です。
5. 読者に購読してもらうなら、メールを有効にします。下の「メール」を見てください。
6. 動かし続けます：アップグレード、バックアップ、アラート。このページの最後にあります。

## 自分のものにする

デスクの設定で、まずこれらを見ます。それぞれの説明は[設定](settings.md)にあります。

- `siteName`：ページのタイトル、題字、メールに出る名前。
- `timeZone`：一日の始まりと終わり、そしてメールを送る時刻の基準。
- `languages`：サイトの言語で、要約を書く言語でもあります。言語が少ないほどモデルの呼び出しも減ります。
- `canonicalOrigin`：サイトの公開アドレス。たとえば `https://news.example.com`。共有カードが使い、検索エンジンはこのアドレスでだけサイトをインデックスし（設定するまではどのページもインデックスされません）、ソースからは連絡先として見えます。
- `sourceRepository`：フッターの GitHub リンクの行き先。手を入れたコードを動かすなら自分のフォークにします。空ならリンクは出ません。
- `docsUrl`：読者向けのドキュメント。フッターからリンクします。空ならリンクは出ません。
- `privacyEmail` と `correctionsEmail`：プライバシーと利用規約のページが読者に示すアドレス。メールを有効にするなら両方とも設定します。
- `keywordsInclude` と `keywordsExclude`：エコーを自分のテーマに絞ります。
- `waveThreshold`：話題が波になるのに、いくつの独立したソースが一致する必要があるか。
- 設定の下にあるソースのグループ：要らないものは切ります。

## メール

読者は朝刊と週刊版を購読できます。メールは有効にするまで止まっています。

- **パソコンやサーバーで**：`SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASSWORD` を設定し（[動かす](running.md)を参照）、デスクで `mailDelivery` を `smtp` にして `mailFromAddress` を設定します。
- **Cloudflare で**：Cloudflare の Email Sending を [Cloudflare へのデプロイ](cloudflare.md)の「メール」のとおりに設定し、`mailDelivery` を `cloudflare` にして `mailFromAddress` を設定します。

するとデスクのメールのタブでテスト送信と次の号のプレビューができます。`privacyEmail` も設定します。プライバシーのページが、購読者が自分のデータを求める先として示します。

## サーバーで

ダウンロードしたプログラムは 127.0.0.1 でしか待ち受けません。ほかの人にサイトを見せるには、サーバーで動かし、サイトのポート 8788 の前に Web サーバーを置きます。パイプラインのポート 8787 は公開しません。Caddy なら証明書も取ってくれます。

```
news.example.com {
	reverse_proxy 127.0.0.1:8788
}
```

デスクの既定のサインイン「このマシンだけ」は、Web サーバーを通ってきたリクエストを断ります。起動する前にパスワードを設定します：`DESK_SIGN_IN=password` と `DESK_PASSWORD`（[デスク](desk.md)を参照）。

動かし続けるには、システムに起動させます。プログラムを `/opt/breaker-delta` に、データを `/var/lib/breaker-delta` に置く systemd の unit です。

```ini
[Unit]
Description=Breaker Delta
After=network-online.target

[Service]
ExecStart=/opt/breaker-delta/breaker-delta
Environment=BD_DATA_DIR=/var/lib/breaker-delta
Environment=DESK_SIGN_IN=password
EnvironmentFile=/etc/breaker-delta.env
Restart=on-failure
TimeoutStopSec=600

[Install]
WantedBy=multi-user.target
```

`DESK_PASSWORD` とモデルのキーは `/etc/breaker-delta.env` に書き、root だけが読めるようにします。サービスを止めるのは Ctrl+C と同じで、進行中の実行は `TimeoutStopSec` まで終わるのを待てます。それから `canonicalOrigin` を公開アドレスにします。

## 動かし続ける

- **アップグレード。** 新しい版は [Releases ページ](https://github.com/daiyanze/breaker-delta/releases)にあります。パソコンやサーバーでは[動かす](running.md)の「アップグレード」、Cloudflare では [Cloudflare へのデプロイ](cloudflare.md)の「更新する」のとおりにします。アップグレードはデータベースに足すだけで、変えた設定は残ります。
- **バックアップ。** パソコンやサーバーでは、プログラムを止めてからデータのフォルダーをコピーします。Cloudflare では D1 が 30 日分の履歴を戻せるように持っていて（`wrangler d1 time-travel`）、`bun x --bun wrangler d1 export bd-content --remote --output backup.sql` で手元に写しを取れます。
- **動いているか。** パイプラインの `/health` が最後の実行を示します。デスクのスキャンのタブには、すべての実行とそこで何が失敗したかがあります。
- **アラート。** メールを有効にして `ALERT_EMAIL` を設定すると、実行が止まったとき（設定 `alertMissedRuns`）や判定があなたを長く待っているときにメールが届きます。
- **判定。** 波ができて 14 日後に検証の期日が来て、モデルが判定を提案します。デスクで確認したときにだけ公開されます。
