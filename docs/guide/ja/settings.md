---
title: 設定。
summary: サイトのすべての設定と、その既定値と、何が変わるか。
updated: 2026-12-11
group: operating
order: 22
---

## 設定のしくみ

設定はデスクの「設定」タブで変え、次の実行から効きます。変更はすべて履歴に残ります。どの項目にも範囲があり、範囲外の値はデスクが拒みます。新しくインストールしたサイトは下の既定値で始まります。アップグレードしても、すでに保存された値は変わりません。新しい版の既定値が違っていても同じです。

キー、パスワード、デスクのサインイン方法は設定ではありません。デスクの編集者に変えられないよう、サイトを動かしている場所で決めます。[動かす](running.md)と[Cloudflare へのデプロイ](cloudflare.md)を参照してください。

## 実行

- `runIntervalMinutes`（既定 `60`）：実行の間隔（分）。15 以上。
- `stepMaxAttempts`（既定 `3`）：ステップを何回試したら実行を失敗とするか。
- `runLeaseMinutes`（既定 `30`）：途中で止まった実行が時間枠を押さえておく時間。過ぎるとほかの実行が続きを引き継げます。
- `fetchTimeoutSeconds`（既定 `20`）：ソースのアドレス一つ、または補強ステップのページ一つにかける時間。
- `fetchRetries`（既定 `2`）：ネットワークエラー、429、5xx のときのやり直し回数。
- `fetchRetryDelaySeconds`（既定 `2`）：最初のやり直しまでの待ち時間。以後は毎回倍にします。
- `keywordsInclude`（既定は空）：設定すると、見出しにこのどれかの語を含むエコーだけを残します。
- `keywordsExclude`（既定は空）：見出しにこのどれかの語を含むエコーを捨てます。

## 波と波高

- `waveThreshold`（既定 `3`）：話題が波になるのに必要な独立したソースの数。
- `halfLifeHours`（既定 `24`）：エコーの重みが半分になるまでの時間。
- `heightScale`（既定 `10`）：すべての波高に掛ける数。
- `sourceBonus`（既定 `0.5`）：一つ目より後の独立したソース一つごとに加わる重み。
- `maxEchoesPerGroup`（既定 `0`）：ソースグループごとに、点の高いエコーをこの数だけ数えます。0 ならすべて。
- `heatNormalisation`（既定 `none`）：`group` にすると、各エコーの注目度をそのグループのふだんの水準で割り、にぎやかなソースが静かなソースを押しのけないようにします。
- `heatReferencePercentile`（既定 `90`）：`group` のとき、グループの最近の注目度のこのパーセンタイルをふだんの水準とします。
- `calmAfterDays`（既定 `7`）：新しいエコーが何日来なければ波が凪になるか。
- `risingPercent24h`（既定 `50`）：24 時間で何パーセント上がれば急上昇とするか。

## まとめと要約

- `assignProviders`（既定：既定のチェーン）：エコーを話題にまとめるモデルチェーン。[モデル](models.md)を参照してください。
- `summarizeProviders`（既定：既定のチェーン）：要約と検証を書くモデルチェーン。
- `queueFallbackMinutes`（既定 `30`）：ジョブキューが要約またはまとめのチェーンの先頭にあるとき、この時間内に答えのないジョブはそのチェーンの残りに回します。
- `modelTimeoutSeconds`（既定 `60`）：モデル呼び出し 1 回を待つ秒数。超えるとチェーンの次の提供元に移ります。遅いローカルモデルなら大きくします。10 から 300。
- `assignBatchSize`（既定 `20`）：まとめの呼び出し一回で扱う新しいエコーの数。
- `assignShortlistSize`（既定 `30`）：まとめの呼び出し一回で示す既存の話題の数。
- `assignActivityDays`（既定 `7`）：これより長く静かな話題は示さず、戻ってきた話は新しい話題になります。
- `summariesPerRun`（既定 `3`）：一回の実行で書く要約の最大数。
- `rewriteAfterNewEchoes`（既定 `5`）：新しいエコーがいくつ来たら波の要約を書き直すか。
- `enrichPagesPerTopic`（既定 `3`）：要約一つのために読むソースのページ数。0 なら読まず、見出しだけで書きます。
- `enrichPagesPerRun`（既定 `9`）：一回の実行で読むソースのページの最大数。`summariesPerRun` の 2 倍以上にします。下回るとデスクが警告します。
- `firstSummaryWaitHours`（既定 `3`）：実行のページ予算が尽きて新しい波のソースのページを一つも読めなかったとき、その最初の要約を待たせる時間。過ぎたら見出しだけで書きます。0 なら待ちません。
- `enrichPageMaxChars`（既定 `4000`）：ページ一つからモデルに渡す文字数。
- `enrichPageMaxKB`（既定 `1024`）：ページ一つをダウンロードする最大キロバイト数。
- `factGateFirstHandSources`（既定 `2`）：高リスクの要約が「未確認」と付けられないのに必要な一次情報源の数。
- `languages`（既定 `en, zh, ja`）：サイトの言語。要約もこの言語で書かれます。

## 的中記録

- `reviewWindowDays`（既定 `14`）：波ができてから検証の期限までの日数。
- `reviewProviders`（既定は空）：判定を提案するモデルチェーン。
- `reviewsPerRun`（既定 `3`）：一回の実行で見直す期限到来の検証の最大数。
- `reviewMinEvidence`（既定 `1`）：判定に必要な外部の証拠の数。足りなければ判定不能です。
- `reviewEvidencePerSource`（既定 `10`）：ソースと検証ごとに残す証拠の最大数。
- `overdueGraceDays`（既定 `3`）：期限から何日たっても判定が確定しなければ期限切れとするか。
- `stubDays`（既定 `8`）：版の前後何日以内に期限を迎える検証や確定したばかりの判定を一面に出すか。

## サイト

- `siteName`（既定 `Breaker Delta`）：ページのタイトルと題字に使う名前。
- `timeZone`（既定 `Asia/Tokyo`）：日付の区切り、サイトに出る時刻、メールの送信時刻。
- `editionDays`（既定 `7`）：サイトが見せる版の日数。きょうを含みます。
- `tideMinWaves`（既定 `2`）：一日の新しい波がこれより少なければ潮汐表を出しません。
- `indexShown`（既定 `10`）：一面の索引に出す行の数。全部の順位は「波の一覧」ページにあります。
- `indexFillRows`（既定 `30`）：広い画面で索引の欄に余白があるとき、最大で何行まで出すか。`0` なら `indexShown` より増やしません。
- `ebbShown`（既定 `6`）：一面の「引き潮のお知らせ」に出す数。全部は「波の一覧」ページにあります。
- `latestChangesShown`（既定 `5`）：一面の「いま変わったこと」に出す数。`0` で欄ごと出しません。
- `newsImages`（既定 `false`）：ニュース画像。配信元が用意したプレビュー画像を配信元から直接読み込み、一面の上位三本、話題ページ、切り抜きに出します。画像がないときは海の絵を出します。オンにするかは運営者が決めます。先に ADR 0031 を読んでください。
- `newsImagesOffGroups`（既定は空）：画像を使わない取得グループ。
- `newsImageChecksPerRun`（既定 `50`）：一回の実行で、保存する前に確かめる画像アドレスの数。`0` で確かめません。
- `trendRuns`（既定 `8`）：波の傾向線に出す実行の数。
- `relatedWaves`（既定 `3`）：話題のページの「いま立っているほかの波」に出す数。
- `classifiedsShown`（既定 `11`）：一面の案内広告に出すエコーの数。
- `feedLimit`（既定 `100`）：検索結果と変化の一覧の 1 ページあたりの件数。
- `recentScans`（既定 `48`）：ソースのページに出すスキャンの数。
- `failingAfterMissed`（既定 `3`）：スキャンを何回続けて逃したらソースを故障と表示するか。それより少なければ遅れと表示します。
- `apiRateLimit`（既定 `60`）：一つのクライアントが `/api/v1` に一分間に送れるリクエスト数。検索にも同じ大きさの別枠があります。
- `siteCacheSeconds`（既定 `60`）：パージとパージの間にサイトがページをキャッシュする秒数。0 ならキャッシュしません。
- `siteSharedCacheSeconds`（既定 `3600`）：Cloudflare で、サイトの前の共有キャッシュにページを置いておける秒数。実行のたびにパージされます。
- `canonicalOrigin`（既定は空）：サイトの公開アドレス。複数のアドレスで届くとき、共有カードに使います。検索エンジンはこのアドレスでだけサイトをインデックスし、各ページはこのアドレスでの自分を正規の URL として示します。空ならどのページもインデックスされません。ソースを取得するときの User-Agent に書く連絡先もこれで、空ならプロジェクトのリポジトリです。
- `sisterBeats`（既定は空）：題字とフッターに並べるほかの Breaker Delta サイト。
- `beatsDirectory`（既定は空）：すべての beat を並べたページ。その横にリンクを置きます。
- `docsUrl`（既定は空）：フッターからリンクするドキュメント。空ならフッターにドキュメントへのリンクは出ません。
- `sourceRepository`（既定 `https://github.com/daiyanze/breaker-delta`、プロジェクトのリポジトリ）：フッターの「GitHub」リンクの行き先。手を加えたコードを動かしているなら、自分の fork を指せます。空ならこのリンクは出ません。
- `privacyEmail`（既定は空）：プライバシーページで、読者が自分のデータの削除や写しを頼む宛先。空ならアドレスは出ません。
- `correctionsEmail`（既定は空）：規約ページで、要約のまちがいを知らせる宛先。空ならアドレスは出ません。

## メール

- `mailDelivery`（既定 `off`）：`smtp`、`cloudflare`、`off` のいずれか。オフ、または選んだ方法の認証情報がないときは、何も送らず、新しいアドレスも保存しません。
- `mailFromAddress`（既定は空）：送信元アドレス。空なら購読フォームは表示されません。
- `mailFromName`（既定は空）：送信者名。空なら `siteName` を使います。
- `mailReplyTo`（既定は空）：返信の宛先。空なら送信元に届きます。
- `mailSendTime`（既定 `08:00`）：朝の版を送る時刻（`timeZone` で）。
- `mailWeeklyDay`（既定 `1`）：週の版を送る曜日。0 が日曜、6 が土曜。
- `weeklyMailWaves`（既定 `7`）：週の版に載せる、その週いちばん高かった波の数。1 から 20。
- `mailBatchSize`（既定 `50`）：一回の接続で送るメールの数。
- `mailMaxAttempts`（既定 `3`）：メール一通あたりの試行回数。
- `mailSendingLeaseMinutes`（既定 `15`）：送信中のメールをほかの送信処理が触らずにおく時間。
- `mailBouncesToStop`（既定 `3`）：何回続けて戻ってきたら、そのアドレスに送るのをやめるか。
- `mailAddLimit`（既定 `200`）：一回の「手で追加」で受け付けるアドレス数。
- `subscribeLimitPerHour`（既定 `10`）：一つのクライアントが一時間に送れる購読フォームの数。
- `subscribeMinFillSeconds`（既定 `2`）：ページを開いてからこれより早く送られた購読はボットのものとみなします。0 でこの確認を切ります。
- `pendingDeleteHours`（既定 `48`）：確認されなかったアドレスを何時間後に消すか。確認リンクの有効期限も同じ時間数で、メールとサイトのページにもその値が出る。
- `unsubscribedDeleteDays`（既定 `30`）：購読をやめて何日後にアドレスを消すか。

## 残すデータ

- `echoRetentionDays`（既定 `30`）：波にならなかった話題のエコーを、最後に見かけてから何日後に消すか。
- `rawRetentionDays`（既定 `30`）：スキャンの生の応答を残す日数。
- `runLogRetentionDays`（既定 `90`）：実行ログを残す日数。

## デスクとアラート

- `deskSignInTries`（既定 `5`）：パスワードを何回間違えたらサインインを止めるか。
- `deskSignInPauseMinutes`（既定 `15`）：止める時間。
- `deskSessionHours`（既定 `12`）：一度のサインインが有効な時間。
- `deskDeleteTopicsMax`（既定 `500`）：デスクで一度に消せる話題の数。
- `deskSlotRetriesPerHour`（既定 `3`）：「この時間枠をやり直す」を一時間に使える回数。
- `reportWindowDays`（既定 `7`）：実行レポートが対象とする日数。
- `alertMissedRuns`（既定 `2`）：実行間隔いくつ分実行がなければアラートを出すか。
- `alertVerdictWaitDays`（既定 `3`）：提案された判定がデスクで何日待たされたらアラートを出すか。
- `alertQueueMissMin`（既定 `4`）：ジョブキューが要約またはまとめのチェーンの先頭にあるとき、1 日に終わったジョブがこの数以上あり、その半分を超えて失敗したら警告を出します。

## アクセス計測

すべて既定でオフです。Umami と Plausible はクッキーを使いません。Google Analytics は使うので、サイトは先に読者の同意を求めます。

- `umamiEnabled`（既定 `false`）：Umami で訪問を数えます。
- `umamiWebsiteId`（既定は空）：Umami のウェブサイト ID。
- `umamiScriptUrl`（既定は空）：自分で動かす Umami の `script.js` のアドレス。空なら Umami Cloud のもの。Umami が有効なあいだ、ページはこのアドレスを許可します。
- `plausibleEnabled`（既定 `false`）：Plausible で訪問を数えます。
- `plausibleDomain`（既定は空）：Plausible に登録したドメイン。
- `plausibleScriptUrl`（既定は空）：自分で動かす Plausible のスクリプトのアドレス。空なら plausible.io のもの。
- `googleAnalyticsEnabled`（既定 `false`）：Google Analytics で訪問を数えます。
- `googleAnalyticsId`（既定は空）：測定 ID。`G-` に英字か数字が続きます。
