# アタロット — ロト練習アプリ

ロト7・ロト6・ミニロトを、**仮想の円**で体験できる練習用 Web アプリです。
本物と同じルール・価格・賞金（目安額）で、数字選び → 購入 → 抽選 → 当選までを体験できます。

**▶ 遊ぶ：https://doylerampo.github.io/atalotto/**

> 練習・娯楽用のアプリです。実際の宝くじの購入・換金はできません。
> アプリ内のお金はすべて仮想のもので、現金や景品と交換できません。
> 「ロト7」「ロト6」「ミニロト」は宝くじの名称で、本アプリは公式とは関係ありません。

## 主な機能

- **ロト3種類**：本物どおりのルールで遊べます。

  | | ロト7 | ロト6 | ミニロト |
  |---|---|---|---|
  | 数字 | 1〜37から7個 | 1〜43から6個 | 1〜31から5個 |
  | ボーナス数字 | 2個 | 1個 | 1個 |
  | 1口 | 300円 | 200円 | 200円 |

- **数字選び**：1回に1〜10口。手動で選ぶほか、クイックピック（自動選択）も使えます。
- **抽選演出**：購入から10秒後に抽選が始まります。ドラムの中で玉がかき混ぜられ、1個ずつ出てきます。番号は暗号論的乱数で決め、本物と同じく玉を戻さずに取り出します。
- **お金（仮想円）**
  - 毎日はじめて開くと 5,000円
  - 7日連続ログインごとに 20,000円
  - 実績を達成すると報酬
- **参加の間隔**：1回参加すると、次の参加まで1時間待ちます（3種類共通）。
- **1週間 買い放題パス**（300,000円）：7日間、代金0円・待ち時間なしで、1日24回まで参加できます。高速抽選も使えます。
- **スキン・称号**：玉・ドラム・当選演出の見た目を変えられます。最高当選額に応じて称号がつきます。
- **記録**：累計収支のグラフ、等級ごとの当選回数（理論上の回数との比較）、期待値の表示があります。
- **日記** — 気分、行動、数字を選んだ理由、500字までのメモを日付ごとに自動保存します。すべて任意です。
- **AI分析** — 当選率を気分・行動・買い方などで比較できます。専用サーバーでは任意でAIレポートも作成できます。
- **遊びすぎ防止**：30分ごとに休憩をすすめる表示が出ます。1日の参加回数の上限も設定できます。

## ローカルで動かす

Python 3.10 以降を使います。追加パッケージやビルドは不要です。

```bash
python3 server.py
```

起動したら http://localhost:8765 を開きます。既存のデータを使う場合は、以前と同じブラウザー・ホスト名・ポートで開いてください。

## 日記とAI分析

「日記」で日付を選ぶと、その日の抽選結果を見ながら記入・編集・削除できます。数字の選択方法は口ごとに自動記録し、過去のデータで選択方法が不明な口は買い方別の集計から除きます。

集計対象は日本時間の今日を含む直近30日間で端末に残っている最新300回までの抽選です。1口ごとは当選口数を購入口数で、1日ごとは1口以上当たった日数を参加日数で割ります。複数のタグを選んだ場合は各タグに含めます。抽選は毎回独立しており、過去の記録から当選は予測できません。

### AIレポートを使う場合

1. 新しい OpenAI API キーをサーバー側の環境変数 `OPENAI_API_KEY` に設定します。Codex Cloud では環境設定のシークレットを使い、送信先を `api.openai.com` に指定します。
2. 設定を反映した環境で `python3 server.py` を起動し直し、ページを再読み込みします。
3. 抽選後、「AI分析」から送信内容を確認して分析します。API利用料がかかります。「7日ごとに自動分析する」を選ぶと、有効化または前回の分析から7日以上経過し、新しい記録があるときにアプリの起動・再表示・日付変更時に更新します。

サーバーはローカル専用です。GitHub Pages では日記と端末内の集計が使えます。AIレポートを一般公開するには、認証と利用制限を備えたバックエンドが必要です。

## iOS アプリ（Capacitor）

Web 版のファイルを [Capacitor](https://capacitorjs.com/) で iOS アプリに包んでいます。ビルドには Mac が必要です。

**必要なもの**：Xcode 26 以上、Node.js 24 以上

```bash
npm install
```

```bash
npm run ios:sync
```

```bash
npm run ios:open
```

- `npm run ios:sync`：`index.html`・`css/`・`js/`・`assets/` を `www/` にコピーし、iOS プロジェクトへ反映します。Web 側を変更したら毎回実行します。
- `npm run ios:open`：Xcode でプロジェクトを開きます。Xcode の「Signing & Capabilities」でチームを選ぶと、実機やシミュレーターで動かせます。

**バンドルID**：`com.doyle.atalotto`（App Store Connect に登録済み）。変えるときは、次の 2 か所を書き換えてください。

- `capacitor.config.json` の `appId`
- Xcode の App ターゲット → General → Bundle Identifier

**iOS 版だけの設定**

- 保存データは localStorage に加えて、端末側の保存領域（Capacitor Preferences）にも書きます（`js/boot.js`）。iOS が WebView のデータを消しても、起動時に戻します。
- 縦向きのみ・iPhone のみ・ライトモード固定です。
- AI レポートはローカルの `server.py` が必要なため、iOS 版では使えません（日記と端末内の集計は使えます）。
- アプリアイコン（`ios/App/App/Assets.xcassets/AppIcon.appiconset`）は、まだ Capacitor の仮アイコンです。

## TestFlight への自動アップロード

`develop` にプッシュすると、GitHub Actions（`.github/workflows/testflight.yml`）が Mac 上で iOS アプリをビルドし、TestFlight にアップロードします。Markdown だけの変更では動きません。Actions タブの「TestFlight」から手動でも実行できます。

**はじめに一度だけ必要な設定**

1. App Store Connect →「ユーザとアクセス」→「統合」→「App Store Connect API」で、チームキーを作ります。アクセス権は **Admin** にします（自動署名で配布証明書を作るため）。
2. ダウンロードした `AuthKey_XXXX.p8`、Key ID、Issuer ID を、GitHub のリポジトリの Settings → Secrets and variables → Actions に登録します。

   | シークレット名 | 中身 |
   |---|---|
   | `APP_STORE_CONNECT_KEY_ID` | Key ID |
   | `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID |
   | `APP_STORE_CONNECT_KEY_P8` | `.p8` ファイルの中身（`-----BEGIN PRIVATE KEY-----` から最後の行まで全部） |
   | `APPLE_TEAM_ID` | Team ID（Apple Developer の Membership に表示） |

3. App Store Connect に、バンドルID `com.doyle.atalotto` のアプリを作っておきます。

**ビルド番号**：`<実行番号>.<試行回数>`（例 `12.1`）を自動で付けます。バージョン（例 `1.0`）を上げるときは、Xcode の App ターゲット → General → Version を変えます。

## クラウドバックアップと引き継ぎ（Firebase）

Firebase プロジェクト `atalotto` を使い、データをクラウドにもバックアップします。

- **正本は端末**：今までどおり端末に保存し、クラウドは控えです。通信できなくても普通に遊べて、つながったときに送ります。
- **登録なし**：起動すると自動で匿名ログインし、本人の領域だけを読み書きします（`firestore.rules`）。
- **引き継ぎコード**：「設定 → バックアップと引き継ぎ」で ID とパスワードを発行すると、機種変更・アプリの入れ直し・Web 版から iOS 版への移行のときに、別の端末で同じデータを続けられます。
- **すべてのデータを消去**：端末とクラウドの両方を消し、新しい匿名ユーザーで始め直します。
- **書き込みを少なく**：変わった部分だけを、数秒分まとめて 1 回で送ります。

**Firestore の構成**

| 場所 | 中身 |
|---|---|
| `users/{uid}` | 所持金・統計・実績・設定などの状態（`state`）と、一覧用の要約（`summary`） |
| `users/{uid}/plays/{抽選ID}` | 抽選 1 回 = 1 ドキュメント。作成後は書き換えられない |
| `users/{uid}/ledger/{年-月}` | 入出金をひと月ごとにまとめて追記 |
| `users/{uid}/diary/{年-月-日}` | 日記 1 日 = 1 ドキュメント |

**Firebase コンソールで一度だけ行う設定**

1. 「プロジェクトの設定」→「マイアプリ」でウェブアプリを追加し、表示された `firebaseConfig` を `js/firebase-config.js` の `window.ATALOTTO_FIREBASE` に入れます（公開してよい値です。設定済み）。
2. 「Authentication」→「ログイン方法」で **匿名** と **メール / パスワード** を有効にします（メール / パスワードは引き継ぎコードに使います。メールは送りません）。
3. 「Firestore Database」→「データベースを作成」で、ロケーション **asia-northeast1（東京）**、**本番環境モード** で作ります。
4. セキュリティルールを反映します。どちらかで行います。
   - GitHub のシークレット `FIREBASE_SERVICE_ACCOUNT` にサービスアカウントの JSON キーを入れると、`firestore.rules` を変えて `develop` にプッシュするたびに自動で反映します（`.github/workflows/firebase.yml`）。
   - または Firebase コンソールの「Firestore Database」→「ルール」に `firestore.rules` の中身を貼って公開します。

**手元で試す（エミュレータ）**

Java 25 以上が必要です。本物の Firebase には触れません。

```bash
npm run emulators
```

別のターミナルで `python3 server.py` を起動し、http://localhost:8765/?emulator=1 を開きます。

**コードを変えたとき**：`src/cloud.js` を変えたら `npm run build:cloud` で `js/cloud.js` を作り直し、両方をコミットします（Web 版は `js/cloud.js` を読み込みます）。

## アクセス解析（Google アナリティクス 4）

アプリ・LP・LP のデモの利用状況を GA4 に送ります（`js/analytics.js`）。測定 ID は Firebase の設定にある `G-V1N0JMRTND` です。

- **どこから来たか**：イベントに `surface` を付けます。`app`（アプリ。iOS アプリも含む）、`lp`（LP）、`demo`（LP から遊ぶデモ）の3つです。iOS アプリかどうかは、ユーザープロパティ `app_platform`（`ios` / `web`）で分かります。
- **送らないもの**：日記の本文、選んだ数字、氏名やメールアドレスは送りません。広告用の機能（Google シグナル・広告のパーソナライズ）も使いません。
- **オフにできる**：アプリの「設定 → 利用状況の分析」をオフにすると、何も送りません。
- **ユーザー ID**：Firebase に匿名ログインすると、その ID を GA4 のユーザー ID にします。引き継いだ端末も同じ人として数えます。
- **手元では送らない**：localhost では送りません。URL に `?ga_debug=1` を付けると送るので、GA4 の「管理 → DebugView」で確認できます。

**主なイベント**

| イベント | いつ | 主なパラメータ |
|---|---|---|
| `page_view` | アプリの画面が変わったとき・LP を開いたとき | `screen_name` |
| `ui_click` | アプリのボタンを押したとき（数字を1つずつ選ぶ操作は除く） | `action`, `target`, `label`, `screen_name` |
| `cta_click` | LP の「無料で遊ぶ」を押したとき | `cta_location`（header / hero / final） |
| `lp_nav` / `feature_preview` / `faq_open` / `language_switch` | LP のメニュー・画面例の切り替え・よくある質問・言語切り替え | `target`, `label` |
| `login_bonus` / `streak_bonus` | ログインボーナス・連続ログインボーナス | `streak`, `login_days` |
| `ticket_purchase` | ロトを買ったとき | `lottery`, `lines`, `cost`, `use_pass`, `quick_lines` |
| `draw_complete` / `draw_skip` | 抽選が終わったとき・スキップしたとき | `lottery`, `best_rank`, `prize`, `net` |
| `pass_purchase` / `skin_purchase` | パス・スキンを買ったとき | `price`, `skin_id` |
| `unlock_achievement` | 実績を達成したとき | `achievement_id` |
| `diary_create` / `ai_analysis` | 日記を初めて書いたとき・AI 分析をしたとき | `mood`, `result` |
| `transfer_issue` / `transfer_restore` | 引き継ぎコードを発行・復元したとき | |
| `rest_reminder` / `setting_change` / `analytics_opt_out` | 休憩のすすめ・設定の変更・分析をオフにしたとき | `setting`, `value` |

**GA4 で一度だけ行う設定**

1. 「管理 → カスタム定義 → カスタムディメンションを作成」で、次のイベントパラメータを登録します（登録したものだけがレポートに出ます）：`surface`, `screen_name`, `action`, `target`, `label`, `cta_location`, `lottery`, `best_rank`, `achievement_id`, `setting`。ユーザースコープで `app_platform` も登録します。
2. 「管理 → イベント」で `cta_click`（LP から遊び始めた）と `ticket_purchase`（ロトを買った）を **キーイベント** にします。
3. 「管理 → データの収集」で **Google シグナルはオフ** のままにします（iOS の「トラッキング」扱いにしないため）。
4. 「管理 → データ保持」で、イベントデータの保持期間を **14 か月** にします。

`js/analytics.js` を変えたら `npm run sync:analytics` を実行し、LP 用のコピー（`lp/analytics.js`、`lp/play/js/analytics.js`）も一緒にコミットします。

## ファイル構成

```
index.html      画面の骨組み
css/style.css   見た目
js/boot.js      起動処理（iOS 版の保存データを復元してから app.js を読み込む）
js/app.js       抽選・当たり判定・お金・画面の切り替え
js/journal.js   日記と分析画面、当選率の集計
js/firebase-config.js  Firebase の接続設定
js/analytics.js Google アナリティクス 4 の計測（LP 用に lp/ にもコピー）
lp/             LP（lp/index.html）と、LP から遊ぶデモ（lp/play/）
js/cloud.js     クラウドバックアップと引き継ぎ（src/cloud.js から npm run build:cloud で作る）
src/cloud.js    js/cloud.js の元のコード
css/journal.css 日記と分析画面のスタイル
assets/         イラスト、Nunito フォント、Lucide アイコン、ライセンス
server.py       ローカル配信と OpenAI Responses API への接続
scripts/        iOS 用に Web のファイルを www/ へコピーするスクリプト
ios/            iOS アプリの Xcode プロジェクト（Capacitor）
capacitor.config.json  Capacitor の設定
.github/workflows/testflight.yml  develop へのプッシュで TestFlight にアップロード
.github/workflows/firebase.yml    セキュリティルールを Firebase に反映
firestore.rules Firestore のセキュリティルール
firebase.json   Firebase CLI とエミュレータの設定
仕様書.md        アプリの仕様書
```

## データの保存

- 日記・所持金・履歴・設定・最新のAIレポートはブラウザの localStorage に保存します。Firebase の設定がある場合は、同じデータを本人だけが読み書きできるクラウド（Cloud Firestore）にもバックアップします。
- AI分析時には日記の選択項目と買い方別などの集計を OpenAI に送信します。参加日のメモ本文とその日の当選口数・購入口数は「メモ本文も送る」をオンにした場合のみ送ります。自動分析とメモ送信は初期設定でオフです。ローカルサーバーには保存せず、Responses API には `store: false` を指定しています。
- 端末・ブラウザ・URLごとに別々のデータになります。別の端末で続けるときは、引き継ぎコードを使います。
- 消去したいときは、アプリの「設定」→「すべてのデータを消去」を使います。

## 仕様

詳しい仕様は [仕様書.md](仕様書.md) を見てください。
