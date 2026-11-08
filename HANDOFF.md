# Bud-Rec 引き継ぎドキュメント

> 新しいチャットセッションを開始するときは、このファイルを読ませてから作業を依頼してください。
> 例: 「BudRec/HANDOFF.md を読んで、状況を把握してから作業を始めて」
>
> 作業場所は 2 系統ある。**パスを間違えないこと。**
> - Windows ローカル: `C:\work\BudRec`（`kakeibo/node_modules` あり → `npx tsc --noEmit` が通る）
> - クラウドコンテナ: `/home/user/BudRec`（node_modules 無し）

最終更新: 2026-11-06 / ブランチ **`claude/reduce-google-relogin-MCMj8`**（開発はこのブランチだけ。`main` も同じ位置に揃えている）。
**次のセッションは Windows ローカル（`C:\work\BudRec`）で行う。始め方は 0 章「次のセッションの始め方」。**
コードは v2.18.0 ＋ Gemini の中継（未ビルド・未登録）。端末: かみしろ = v2.17.5（EAS `d56f2589`、2026-11-03）、あか = v1.x（古い）。
push はユーザーの指示があるときだけ。
最新の EAS ビルドは **v2.19.0 `8616424f`**（2026-11-08 起動。複数レシートの自動登録入り。結果は `kakeibo/.build-status.txt` と Discord。あかの端末にはこれを入れる）。その前は v2.18.1 `94e2d914`（品目の修正入り。かみしろの端末で動作確認済み）。その前は v2.18.0 `25dfa765`（2026-11-07 成功。中継版。かみしろの端末に入れた）。その前は v2.17.5 `d56f2589`（2026-11-03 成功。期限 11/17）、v2.16.0 `bb4497fc`。APK は expo.dev のビルドのページから。
**端末には EAS のビルドだけを入れる**（GitHub Actions の APK は署名が毎回変わり、上書きできない）。

## 0. 現在地（2026-11-06 時点）

### 状態
- コードは **v2.18.0**（未ビルド）。設定画面のいちばん下に `v2.18.0` のように表示される。
  端末: かみしろ = v2.17.5（2026-11-03 に入れた）、あか = v1.x（v1.9.0 より前と見られる。次のビルドで v2.18 系に入れ替える）。
  実機確認済みはサプリの CSV 取り込みと月初のヘッダー（I2）だけ。ほかの v2.8〜2.18 は未確認
  タブは 撮影 / 食事 / からだ / 一覧（設定の「タブ」で表示・並び順を変えられる。⚙ はどのタブからも開ける）
- スプレッドシートの食品データは差し替え済み（`_foods` 427 品目・`_menus` チェーン店 23 社 6,047 メニュー・`_chains`）。
  元データは `private/food-research/`（git 管理外。リポジトリが public なので家計・健康のデータは置かない）
- ヘルスコネクトに b.ring のアプリが書いていることを確認済み。v2.9.1 のビルド（ヘルスコネクト入り）はユーザーが動作確認済み
- **Google スプレッドシートの連携（`mcp__Google_Sheets__*`）はクラウドセッションで使えた**（2026-10-16〜11-05）。読み取りだけ。ローカルセッションで使えるかは未確認。手順と注意は 7 章

### 最近の版（新しい順）
- **v2.19.0（2026-11-08、EAS `8616424f`）: 1 枚の写真に 2 件以上のレシートがあっても、明らかに問題なければ確認なしで登録**。
  v2.18.1 はかみしろの端末で品目が入ることを確認済み（2026-11-08）。条件は `services/AutoRegister.ts`: 店名・金額があり日時が印字から取れている／
  品目があり合計との差が 1 割以内（外税は収まる）／日付が未来でも 62 日より前でもない／写真内に同じ店・同じ金額がない／登録済みと同じでない（`OcrWorker.manyReceiptsBlocker`）。
  1 件でも外れたら写真ごと従来どおり「要確認」（理由は console.log）。一部だけ先に登録する形はとらない（ユーザー了承）
- **v2.18.1（2026-11-07）: 複数レシートを並べて撮ると品目（メモ欄・`_items`）が空になる件の修正**。v2.18.0 の実機で Seria・天丼てんやの 2 件が
  メモも品目も空だった（中継は正常。10/22 ごろの v2.15.2 でも LAWSON・FamilyMart などで同じ症状があり、以前からの弱点）。
  原因: 出力の型で `items` が任意で、1 回目の軽いモデルが省いていた。直し方: `items` を必須にし、指示と出力例（2 枚目にも品目）を直した。
  それでも金額があって品目が空のレシートは、上位モデルで品目だけ読み直す（`GeminiProvider.fillMissingItems`。料理の読み直しと並べて行う。
  駄目なら品目なしで登録）。v2.18.0 のビルド（`25dfa765`）はかみしろの端末に入れたが、あかの端末には v2.18.1 を入れる（ユーザー判断 B 案）
- **2026-11-04〜05 セキュリティ対応（ユーザーからの指摘）**: Gemini の API キーが `EXPO_PUBLIC_GEMINI_API_KEY` で APK に埋め込まれていて、
  公開リポジトリの `.build-status*.txt`・HANDOFF・GitHub Actions の Artifacts から APK を入手した人がキーを取り出せた。
  課金は無効（請求先アカウントなし）、30 日の Gemini API は 160 回で不審な利用は無し（ユーザーが確認）。
  対応: 状態ファイルを追跡から外す（`c986dc3`）、HANDOFF から APK の URL を消す（`a8f9e0b`）、**中継（A1 案・Cloudflare Workers）を作った**
  （`proxy/gemini/`。仕様書 §6.1）。アプリはキーを持たず `EXPO_PUBLIC_GEMINI_PROXY_URL` を見る。GitHub Actions もキーの代わりに中継の URL を書く。
  **残りはユーザーの作業（指示したときに説明する）**: 新しいキーを作る（AI Studio で作るとサービスアカウントへの紐付けと「Gemini API」の制限が付く）→
  Worker を登録して秘密の設定を入れる → `.env` と EAS の環境変数に中継の URL → ビルドして両方の端末に入れる → 古いキーを削除 →
  GitHub Secrets の `EXPO_PUBLIC_GEMINI_API_KEY` を削除（a 案。ワークフローは残す）。新しいキーは会話に貼らない。履歴の書き換えはしない
- v2.18.0（2026-11-03。未ビルド）: ユーザーが採用した 3 件。
  ① 来客など、夫婦以外とも分けた品（仕様書 §9-4）。食事の編集画面の品ごとに「ほかの人とも分けた: 3人で〜6人で」。食べた人の割合を 1/N。一覧には「（N人で）」。
  ② **同じレシートの撮り直しは登録しない**（#4 の A 案。§5.8）。金額・印字の日時（分）・店名の頭が同じなら登録せず「要確認」に残す。
  ③ **自炊の作った量（何人前）**（#5。作り置きは「たまに」なので B 案。§5.3.1）。モデルに作った量が何人前かを見積もらせ、栄養は 1 皿分。
  `_meals` に X 列 `batch_servings` を足した（MEALS_RANGE を A:X に。行の書き換えも A:X）。編集画面で「作った量: N人前」を直せる。
  ビルド対象から `claude/competent-bose` を外した。**次のビルドは月末までに、両方の端末（あかは v1.x から）に入れる**（ユーザー判断 2026-11-03）
- v2.17.6（2026-11-03。未ビルド）: **月初の固定費（家賃）が 2 行できる不具合の修正**。2026-10・2026-11 とも家賃が 2 行ずつできていた（どちらも片方はユーザーが削除済み）。
  原因: `applyRecurringEntries` が今月のシートが無いまま今月の行を読み（0 件）、1 件目の追記の中でシートが作られて（`ensureSheetExists`）
  `copyRecurringRowsToNewMonth` が前月の固定費をコピーし、その後に同じ固定費をもう 1 回追記していた。直し方: 先にシートを作ってから今月の行を読む。
  重複の判定は source が recurring の行に加え、recurring の印の行も見る（シート作成時のコピーは元の行の source を写すため）。
  **あかの端末はかなり古い版（v1.9.0 より前）と見られる**: あかの行（撮影・Gmail・手入力、2026-10-31 まで）はすべて M〜O 列（entry_id・rev・writer）が空。
  2026-11 の家賃 2 行も M〜O 列が空なので、あかの端末の古いコードが作った可能性が高い。v2.17.6 を入れないと、月初の二重は直らない
- v2.17.5（2026-10-22。2026-11-03 にビルド起動）: **v2.16.0 で写真の読み取り（OCR）が失敗し続けた件の修正**。
  v2.16.0 は写真の判別の 1 回目から上位モデル（flash）を使っていて、時間切れ（60 秒）・混み合い（503）でも別のモデルに切り替えず失敗にしていた。
  スプレッドシートでは、v2.16.0 の端末（かみしろ）の撮影の登録が 10/10〜10/21 に 0 件（手入力 3 件）、v2.15.x の端末（あか）は撮影が続いていた。
  直し方（ユーザーの案）: 1 回目は軽いモデルで全部読み、料理が写っていたときだけ上位モデルで料理を読み直す（駄目なら 1 回目の料理）。
  503・500・時間切れでも別のモデルに切り替える（`geminiModels.shouldTryAnotherModel`）。仕様書 §5.1。
  **暫定対応: かみしろの端末に v2.15.2 の APK を入れ直す（ユーザーが実施。2026-10-22）**。端末の実際のエラー文は残っておらず未確認
- v2.17.4（2026-10-17。未ビルド。11/1 のビルドに含める）: v2.16〜2.17 の見直しで見つけた 1 件を修正。外食の料理で器の大きさからの量の見積もりを
  栄養の調査に渡したとき、その回の量の値が `_foods` にその料理の標準の値として残っていた → 公式の値が取れたときだけ残す（`MealProcessing.recordMeal`）。
  `eas.json` に `cli.appVersionSource: "local"`（未設定時の既定と同じ。eas-cli 25.1.1 のソースで確認。ビルド時の注意表示が消える）。
  見直しで問題が無かったもの: 写真の判別の上位モデル（`geminiModels` の quality）、相手の記録の保留（フラグ false で v2.16.0 と同じ見え方）、
  v2.17.2 の 2 件。文字サイズ: 行の高さ（`lineHeight`）は RN の Android 実装で文字と一緒に拡大されることをソースで確認し、直していない
- 2026-10-17 スプレッドシート確認: `_foods` の「ラーメン」（外食・店なし・推定 470 kcal）は 1 行だけ。v2.16 からは具材付きの名前で記録されるので残してよい。
  `_meals_2026-10` に「ラーメン」の食事が 1 件（チャーシュー麺のもの）。**アプリの食事の編集で料理名を「チャーシュー麺」に直すと推定し直せる**（ユーザーが行う）
- v2.17.3（2026-10-16 夜）: 端末の文字サイズを大きくしても崩れにくくした（アクセシビリティ。ユーザー判断で「文字の大きさ」を対象に決定）。
  固定幅の単位・ラベル・数値の入力欄を最小幅に、一覧の検索欄を最小の高さに。丸いボタンの中の記号（⤒↑↓⤓・＋−・✓・ロゴの絵文字）は拡大しない。
  **端末の文字サイズを最大にして全画面を見る実機確認が要る**（8 章「v2.17 の実機確認」）
- v2.17.2（2026-10-16 夜）: 既知の弱点 2 件を直した。
  ① サプリ CSV の「クエン酸カリウム」のような**ミネラルの塩**を元素の量に直す（14 種の表。表に無い「卵殻カルシウム」などは栄養素に足さず「その他の成分」へ）。
  別名表の「L-アスコルビン酸」の書き損じ（`laスコルビン酸`）も直した。② 週ごとの自動の提案は、作る前と Gemini の答えの後に `_advice` を読み直し、
  もう 1 台が作っていればそれを使う（仕様書 §11.2.2・§11.5）。`_supplements` の登録済み 6 件にカリウムの値は無く、入れ直しは不要（スプレッドシート連携で確認）
- v2.17.1: **v2.17.0 の相手の記録の表示を保留にした**（2026-10-16 ユーザー判断。本人の許可なく相手の身体情報を全部見られるのは望ましくない）。
  `ActivityService.PARTNER_BODY_VIEW_AVAILABLE = false` で切り替えを出さない。コードは残してある。
  再開するときは本人のオプトイン（`_nutrition_prefs` の `body_share` 列、既定 OFF）を先に実装する。手順は仕様書 §12.3「再開時の方針」
- v2.17.0: からだタブで相手の記録を見られるようにした（`_activity` に相手の行があれば「自分 / 相手の名前」の切り替えが出る）→ v2.17.1 で保留
- v2.16.0: 料理の写真の判別の精度上げ（料理名にトッピング・サイズを含める、見た目のメモを栄養の推定に添える、外食にも量の見積もりを渡す、
  写真の判別だけ `gemini-flash-latest` を先に使い、枠切れなら lite に逃げる。§5.1・§6）。きっかけは「チャーシュー麺がラーメンと判定されてカロリーが低い」。
  既知の弱点: 「ラーメン」として `_foods` に入った古い値は残る（過去の食事は料理名を直すと推定し直せる）
- v2.15.2: サプリの一覧に、栄養素でない成分（乳酸菌・クエン酸など）のメモも出す
- v2.15.1: 設定画面のいちばん下にバージョンを表示

### 次のセッションの始め方（Windows ローカル。2026-11-06 に用意）
1. **ローカルを origin に合わせる（ユーザーが行う。2026-11-04 の指示）**: ローカルは v2.17.5（`7976705`）の上に未 push のコミット `32bf53f`
   （状態ファイルを .gitignore に入れるもの）が 1 件ある。同じ変更は `c986dc3` で origin に入ったので、`32bf53f` は捨てる。
   ```powershell
   cd C:\work\BudRec
   git fetch origin
   git status                      # 変更中のファイルが無いことを確かめる
   git branch backup/local-32bf53f 32bf53f   # 念のため控え（push しない）
   git reset --hard origin/claude/reduce-google-relogin-MCMj8
   git log --oneline -1            # 最新のコミットになっていれば OK
   cd kakeibo; npm ci; npx tsc --noEmit   # 部品を揃えて型チェック（エラー 0 件）
   ```
   `kakeibo\.build-status*.txt` は .gitignore に入ったので残っていてよい。`kakeibo\.env` は追跡外なので消えない。
2. 下の「残タスク」の 1（Gemini のセキュリティ対応）から進める。**ユーザーの作業は、その段階になったら手順を説明してから行ってもらう**（ユーザーの希望）

### 残タスク（優先順）
1. **Gemini のセキュリティ対応（A1 案）の仕上げ**。コード（中継 `proxy/gemini/` とアプリ側 `providers/geminiProxy.ts`）は push 済み・未登録。
   **中継を登録するまで、このコードでビルドした APK は Gemini を呼べない**（読み取り・栄養の調査が止まる）。今の v2.17.5 の APK は古いキーで動く。
   **2026-11-07 の進み具合**: 1〜3 は済み（Cloudflare は既存アカウント、サブドメイン `svnsfy.workers.dev`。中継の URL は
   `https://budrec-gemini-proxy.svnsfy.workers.dev`。トークン無しで 401 を確認。秘密の設定 3 つを登録済み）。
   4 の `.env`・EAS の環境変数は入れ替え済み。**EAS の preview から Google のクライアント ID 2 つとスプレッドシート ID が消えていた**
   （古いキーを消したときに一緒に消えたと見られる）ので `.env` から入れ直した。今は 4 つ（中継の URL・クライアント ID 2 つ・スプレッドシート ID）。
   v2.18.0 のビルドを起動（EAS `25dfa765`、2026-11-07）。あかの端末は **GitHub Actions の APK なのでアンインストールが要る**
   （先に「未送信の変更」「要確認」が 0 件かを確かめ、入れ直した後は前と同じユーザー名を入れる）。
   手順（それぞれ、その段階でユーザーに説明してから行ってもらう）:
   1. Cloudflare のアカウントを作る（無料）
   2. 新しい Gemini のキーを **Google AI Studio** で作る。Cloud コンソールの作成画面では「Generative Language API」は「**Gemini API**」という名前で、
      サービスアカウントへのひも付けが要る。今のキー「Gemini API Key」は AI Studio で作ったもので、`ais-gemini-key-…` のサービスアカウントにひも付き、
      制限は Gemini API。新しいキーも同じ形になっているか、Cloud コンソールの「認証情報」で確かめる。**キーは会話に貼らない**
   3. 中継を登録する: `proxy/gemini/README.md` の手順（`npx wrangler login` → `npx wrangler deploy` → `wrangler secret put` で
      `GEMINI_API_KEY`・`ALLOWED_EMAILS`（2 人の Google アカウント）・`ALLOWED_CLIENT_IDS`（`.env` の Android・Web の OAuth クライアント ID））。
      確認: トークン無しで `/v1beta/models` を呼ぶと 401（`x-proxy-error: auth`）。中継のコードは偽の応答でしか試していないので、ここで初めて実物で動く
   4. `kakeibo\.env` と EAS の環境変数（preview）に `EXPO_PUBLIC_GEMINI_PROXY_URL=<中継の URL>` を入れ、`EXPO_PUBLIC_GEMINI_API_KEY` は消す。
      v2.18.0 をビルドして**両方の端末**に入れ、写真の読み取り・栄養の調査が動くことを確かめる（あかの端末は v1.x からなので、署名が違えばアンインストールが要る。
      その場合は端末にだけある写真が消え、再ログインが要る。事前にユーザーに確認する）
   5. 古いキーを削除する（4 が済んでから。先に消すと今の APK の読み取りが止まる）
   6. GitHub Secrets の `EXPO_PUBLIC_GEMINI_API_KEY` を削除する（ワークフローは残す＝a 案。ワークフローはもうキーを使わず、
      必要なら Secrets に `EXPO_PUBLIC_GEMINI_PROXY_URL` を足す）
2. **ブランチ 12 本の削除**（GitHub の Web。9 章「ブランチの状態」。クラウドからは 403 で消せなかった）。ローカルの `backup/local-32bf53f` も不要になったら消す
3. **実機確認**: H5（写真の 2 段読み）から。H1〜H4、G1〜G6、F1〜F10、I1・I3（8 章。Discord に送った一覧の ID）。v2.18.0 の 3 件（来客と分けた品・
   同じレシートの撮り直し・自炊の作った量）と月初の固定費（12/1 に確認できる）。10 月の「ラーメン」の食事を「チャーシュー麺」に直す（ユーザー）
4. `_chains` で「調査待ち」（requested）になったチェーンがあれば、公式の栄養表を調べて `_menus` に足す表を作る
   （`private/food-research/work/` の FORMAT.md・finalize.py の流れ。ユーザーが PC でインポート）。2026-11-03 の確認では requested は 0 件
5. Anker の体重計（Eufy）をヘルスコネクトにつないだら、体脂肪率の表示と体重の推移・摂取カロリーの比較を足す（仕様書 §12.4。つなぐのはユーザー）
6. 相手のからだの記録の表示 → v2.17.1 で**保留**。再開はユーザーの指示があってから（仕様書 §12.3「再開時の方針」）
7. EAS ビルドは**まとめて**起動する（無料プランの月の回数に上限。2026-10 は 17 日で使い切った）。ビルド前に `npm ci` を疑う（11/03 に部品の欠けで失敗した）

### ユーザーの決定（2026-10-16〜11-05）
| 事項 | 決定 | 意味 |
|---|---|---|
| EAS ビルド | 今ビルドする | 上の残タスク 1 |
| Play ストア公開 | **公開しない**（二人用の配布を続ける） | 8 章「Play ストア公開に向けて」は凍結（API キーは 2026-11 に中継へ移す） |
| アクセシビリティ | **文字の大きさ**を対象 | v2.17.3 で対応。読み上げ・コントラストは対象外 |
| SuicaCSV | **見送り** | 交通費は手入力・レシートのまま |
| GPS で店を特定 | **保留を続ける** | 課金が要るため |
| 古いブランチ | 9 章「ブランチの状態」 | |
| Gemini のキー（2026-11-05） | **A1 案: Cloudflare Workers の中継**（キーをアプリから外す） | 課金は無効のまま。履歴の書き換え（強制 push）はしない |
| GitHub Actions（2026-11-05） | **a 案: ワークフローは残し、Secrets の Gemini のキーを消す** | ビルドの確認として使う。端末には入れない |
| 同じレシートの撮り直し（2026-11-03） | 登録する前に止める（A 案） | v2.18.0 |
| 自炊の量（2026-11-03） | 作った量（何人前）を持つ（B 案。作り置きは「たまに」） | v2.18.0 |

### これまでの経緯
#### 2026-10-08〜09（v2.7〜v2.10）
- 仕様書 §8.8 の残り（一括調査の窓口・チェーン店のメニュー・パッケージ画像・圏外の購入回数）と、過去レシート・チェーン店の栄養の一括調査
- 外食メニューの `_menus` 分離・チェーン店の ON/OFF と候補探し・店のオリジナル商品（PB）を店ごとの鍵に・見出しの自動補正（v2.7）
- 食事タブを 1 日ごとの栄養管理に作り直し（食事摂取基準 2025 で不足・適正・過剰、サプリ、推移のグラフ、共有の切り替え、朝 4 時区切り）。
  一覧・食事は端末の控えを先に出して待たせない（v2.8。仕様書 §11）
- からだタブ（ヘルスコネクトから歩数・睡眠・活動・体重を読んで `_activity` に残す、活動レベルを歩数から自動、寝不足と食べ過ぎの比較。v2.9。§12）
- 食事の品ごとに「栄養を直す」「表示を撮る」（包装の栄養成分表示を読み、何割・何粒・何 g でも入れられる。食品データにも登録）。
  写真から食べた量（g）と包装の表示を読む（v2.8.3〜2.10.2。§11.2.1）
- 各段階で critic レビューをかけて修正済み

#### 2026-10-10（v2.11.0〜v2.15.0。すべて実機未確認）
- v2.11.0 日本食品標準成分表（八訂）増補2023年を同梱（量り売りの食材の調査・自炊の料理で成分表の値。出典は設定画面。仕様書 §4.1）
- v2.12.0 サプリの CSV / TSV 取り込み（§11.2.2）。本人の CSV を整形したものは `private/supplements/supplements_import.csv`（git 管理外）
- v2.13.0 今日の栄養の判定を「食べた回数 ÷ 1 日の食事回数」のペースで（§11.4。食事回数は「表示」で 2/3/4 食）
- v2.14.0 レシートから直後の食事を登録（§5.7。1 人分は本人、2 人分は要確認。朝の購入は昼食。「食べていない（在庫に戻す）」）
- v2.15.0 1 週間・1 か月の記録から食事の改善とサプリの提案（§11.5。推移タブの「提案」。週ごとの自動作成スイッチ）
- critic レビュー 3 回分の指摘を反映。残している既知の弱点: 自炊の「一人前」と 1 品全体の量のあいまいさ（以前から）、
  サプリ CSV の「クエン酸カリウム」のような塩の末尾一致（カリウムの量として入る）、同じ人が 2 台で同時に月曜に開くと提案が 2 行できる（後ろ 2 件は v2.17.2 で修正）

### 環境の注意
- 型チェック: `cd C:\work\BudRec\kakeibo; npx tsc --noEmit`（エラー 0 件が正常）
- ビルド: android-build スキルの流れ（`npx eas-cli build --platform android --profile preview --non-interactive --no-wait --json` →
  `C:\work\tools\watch-build.ps1` を切り離して起動。待ち上限 6 時間。結果は `kakeibo/.build-status.txt` と Discord）
- バージョンはユーザー向けの挙動が変わるコミットごとに `kakeibo/package.json` と `kakeibo/app.json` の両方を上げる
- ネイティブの部品: react-native-health-connect（v4.1.3）と expo-build-properties（minSdk 26）。app.json の android.permissions に
  ヘルスコネクトの読み取り権限。`plugins/withOcrForegroundService.js` は外さない
- 食事・栄養・からだの仕様は **`docs/meal-nutrition-spec.md` を正とする**（§3 データモデル、§8.8 食品データ、§11 栄養管理、§12 からだ）
- 食事摂取基準の値は `kakeibo/services/dri2025.ts`（`private/food-research/work/dri/dri_2025.tsv` から生成。手で直さない）

---

## 1. プロジェクト概要

夫婦で使う家計簿 Android アプリ。レシート撮影（AI-OCR）・Gmail の購入明細メール・手入力から
支出を記録し、**Google スプレッドシートをそのままデータベースとして**保存する。
専用サーバーは無く、アプリから Google API を直接叩く構成。

- リポジトリ: `kamishirobdg/BudRec`
- 作業ブランチ: **`claude/reduce-google-relogin-MCMj8`**（このブランチ以外に push しない）
- アプリ本体: `kakeibo/` サブディレクトリ（`my-next-app/` は無関係の残骸）
- Android 専用（iOS ビルドは未対応）
- パッケージ名: `com.svnsfy.kakeibo` / 表示名: `Bud-Rec`

## 2. 技術スタック

| 領域 | 採用技術 |
|---|---|
| フレームワーク | Expo SDK 54 / React Native 0.81 / TypeScript |
| 認証 | Google OAuth（`expo-auth-session`、ネイティブ SDK は未使用） |
| DB | Google Sheets API v4（axios で直接呼び出し） |
| メール取込 | Gmail API |
| OCR | Gemini API（`providers/` で AI プロバイダーを抽象化。Claude/GPT は未実装） |
| ナビゲーション | `@react-navigation/bottom-tabs` |
| CI/CD | GitHub Actions → Android リリース APK を Artifacts に出力 |

redirectUri は `com.svnsfy.kakeibo:/oauthredirect` 固定。

## 3. ディレクトリ構成

```
kakeibo/
├── App.tsx                  タブナビゲーション・サインイン判定・Gmail自動取込(5分クールダウン)
├── app.json                 Expo設定（アイコン/スプラッシュ/背景色 #2e7d32）
├── .env.example             必要な環境変数のテンプレート
├── assets/                  icon.png / adaptive-icon.png / splash-icon.png（緑背景＋💰）
├── components/
│   ├── ErrorBoundary.tsx    描画中の例外を受け止める。App全体＋タブ単位で使う
│   ├── ZoomableImage.tsx    ＋/− で拡大して縦横に動かせる画像
│   └── MealPhotos.tsx       食事・レシートの写真（自分の端末は元の写真、相手の端末は共有版）
├── screens/
│   ├── HomeScreen.tsx       (52行) ホーム
│   ├── CameraScreen.tsx     (1093行) レシート撮影・ギャラリー選択・OCR→確認→保存
│   ├── SummaryScreen.tsx    (1579行) 一覧/集計画面 ＋ 明細編集モーダル ★中核
│   ├── SettingsScreen.tsx   (768行) ユーザー名・Gmail連携・カテゴリ管理・未送信キュー
│   ├── ReceiptReviewModal.tsx (385行) 複数明細の確認・編集（保存前／登録後の両方で使う）
│   ├── PendingReceiptsModal.tsx 「要確認」の画像一覧（再開・手入力・確認・破棄）
│   ├── MealsScreen.tsx      「食事」タブ（日ごとの一覧・栄養の合計）
│   ├── MealEditModal.tsx    食事の編集（食べた人・割合・品・確定・以前の内容に戻す）
│   ├── PersonalModal.tsx    (297行) 個人支出モーダル（読み出しのみ）
│   └── MemoText.tsx         メモ内の価格を太字表示
├── services/
│   ├── AuthService.ts       OAuth・トークン保存(expo-secure-store)・AuthError
│   ├── SheetsService.ts     (974行) Sheets 全操作 ★中核
│   ├── httpRetry.ts         429/5xx/通信断の再送（指数バックオフ）
│   ├── WriteQueueService.ts 送れなかった書き込みの退避キュー
│   ├── LastBatchService.ts  直近に登録した行の記録（「前回の登録」用）
│   ├── GmailService.ts      Gmail検索→パース→行追加
│   ├── GmailProgressService.ts
│   ├── ReceiptQueueService.ts  レシート画像と状態（OCR待ち/中止/失敗/確認待ち）
│   ├── OcrWorker.ts         裏で 1 枚ずつ OCR（フォアグラウンドサービス）
│   ├── ReceiptProcessing.ts OCR→行の組み立て→保存（画面に依存しない部分）
│   ├── MealService.ts       食事のシート（_meals）の読み書き・rev・履歴
│   ├── MealProcessing.ts    食事写真の判別→レシートとの突き合わせ→栄養→割り振り
│   ├── SharedPhotos.ts      二人の食事の写真を共有用シート（非表示）経由で見せる
│   ├── PhotoStore.ts        写真を端末に残す（photos/receipts・photos/meals）
│   ├── Nutrients.ts         栄養素の定義（成分表の INFOODS タグ）と合計
│   ├── BackgroundOcr.ts     推定待ちを処理し直す Android の定期実行
│   ├── DuplicateDetector.ts 重複候補の検出
│   ├── CategoryService.ts / UserService.ts / PreferencesService.ts / Storage.ts
├── plugins/
│   └── withOcrForegroundService.js  OCR 用フォアグラウンドサービスのマニフェスト設定
└── providers/
    ├── AIProvider.ts        OCRプロバイダーのインターフェース
    └── GeminiProvider.ts    Gemini 実装
```

## 4. データモデル（スプレッドシート）

月ごとに `YYYY-MM` という名前のシートを作り、1 行 = 1 支出。列範囲は **`A:O`**（v1.9.0 で M 列、v2.0.0 で N・O 列を追加）。

```
A timestamp | B source | C user  | D store   | E category | F amount
G memo      | H counted_amount   | I excluded | J confirmed | K recurring | L deleted
M entry_id（行の ID。v1.9.0 以降に追加した行だけ）
N rev（同時編集の検出用。書き換えるたびに 1 増える。v2.0.0 以前の行は空 = 0）
O writer（最後に書いた端末の ID。端末ごとに一度だけ作って Storage の device_id に保存）
```

- **支出行の書き換え（編集・除外などの切り替え・固定費・削除）は `SheetsService.writeRowWithRev` を通る。**
  書く前に行を読み、N 列の rev が画面に読み込んだときの値と違い、**かつ最後に書いたのが別の端末（O 列）なら**
  `ExpenseConflictError`（ほかの端末が先に変更した）。最後に書いたのが自分なら競合にしない
  （同じ行を続けて操作した・古いオフラインキャッシュから操作した・届いたのに応答が無く送り直した、を自分との競合にしないため）。
  一覧画面は「相手の内容を残す / 自分の内容で上書き」を選ばせる。書くのは操作の列から N 列までの連続した
  範囲を 1 回の PUT で（間の列は読んだ値を書き戻す）。編集と削除は直前の内容を `_history` に残し、
  編集画面の「以前の内容に戻す」から戻せる。未送信キューから流すときに食い違ったら「競合」で止め、
  設定画面の「未送信の変更」で上書きか破棄を選ばせる（`WriteQueue.forceRetry`）。
  自分の書き込み同士で競合扱いにならないよう、書けたら手元の行と後続の未送信項目の rev を進める
  （`applyRev` / `WriteQueue.advanceBaseRev`）。

購入品目は `_items_YYYY-MM`（購入月ごと）に 1 行 = 1 品目で入る（`entry_id` で支出行とひも付く）。
列の定義は `docs/meal-nutrition-spec.md` §3.2。

食事関係のシート（v2.0.0。定義は仕様書 §3）: `_meals_YYYY-MM`（1 行 = 1 人 × 1 品）、`_meal_corrections`、
`_history`（食事・支出行の上書き前の内容）、`_shared_photos`（**非表示**。二人の食事の写真を base64 で一時的に置く）、
`_users`（各端末のユーザー名。代理入力の相手の候補）。

```ts
interface ExpenseRow {
  timestamp: string;      // 'YYYY/MM/DD HH:MM:SS'（ISOではない）
  source: string;         // 'camera' | 'gmail' | 'manual' | 'suica'
                          // | 'proxy_camera' | 'proxy_manual'（代理入力）
                          // | 'recurring'（固定費の自動生成）
  user: string;           // 対象者名。代理入力時は「入力者」ではなく「対象者」が入る
  store: string;
  category: string;
  amount: number;
  memo: string;
  countedAmount: number;  // 集計に使う金額（一部計上のとき amount と異なる）
  excluded: boolean;      // 集計対象外
  confirmed: boolean;     // 重複警告を確認済み
  recurring: boolean;     // 固定費フラグ → 翌月に自動コピー
  deleted?: boolean;      // 論理削除（getRows で除外される）
  rowIndex?: number;      // 読み出し時に付与（1-based、ヘッダー=1）
  sheetName?: string;     // 読み出し時に付与
}
```

設定用シート（先頭 `_` で月次シートと区別）:
`_settings`（ユーザー/カテゴリ）,
`_config`（既定一部計上額・Gmail検索期間・固定費を月初コピー済みの月）,
`_gmail_filters`, `_gmail_processed`（処理済みメールID・非取引としてスキップしたID）

### タイムスタンプの落とし穴（重要）
Hermes エンジンでは `new Date('2026/07/30 12:00:00')` が **NaN** になる。
そのため `sheetNameFromTimestamp()` は正規表現でパースしている。
**タイムスタンプ文字列を扱うコードで `new Date()` に頼らないこと。**
また `USER_ENTERED` で書き込まれた過去データが数値（シリアル値）化しているケースがあり、
`normalizeTimestamp()` / `serialToTimestamp()` で読み出し時に文字列へ戻している。

## 5. 実装済み機能

- Google サインイン（トークンは SecureStore。下記「再ログインを減らす対策」参照）
- レシート撮影 / ギャラリー選択 → Gemini OCR → 内容確認 → シートへ追加
  （**モデル名は固定せず実行時に解決する**。下記参照）
- **複数レシートの一括読み取り**: 並べて 1 枚に収めて撮ると、写っている枚数ぶん行を作る（下記参照）
- **読み取り結果の確認画面**: 2 件以上読めたときは保存前に一覧で確認・編集できる（下記参照）
- **「前回の登録」**: 一覧から、この端末で最後に登録した行だけをまとめて見直せる（下記参照）
- Gmail 取込（アプリ復帰時に 5 分クールダウンで自動実行、設定画面から手動実行も可）
- 重複警告（`DuplicateDetector`）＋「確認済み」フラグ
- 一覧画面: 期間切替（月/年/全期間）・並び替え（日時/金額/カテゴリ）・**店舗名/メモの検索**・
  **段階的な描画（50 件ずつ・スクロールで追加読み込み）**
- 合計カード（緑）＋ユーザー別ピル表示
- **カテゴリ別 ⇄ 人別 の表示トグル**（カテゴリカード右上の「人別」ボタン）
- **カテゴリ行をタップすると明細をそのカテゴリだけに絞り込む**（もう一度タップ、または
  明細ヘッダー右のチップで解除。合計ビュー・人別ビューのどちらからでも選べる。
  照合キーは表示名なので空カテゴリは '未設定' に寄せる）
- 明細ごとのトグル: 除外 / 一部計上 / 固定費（`ToggleChip` コンポーネント）
- 明細編集モーダル（取込元・ユーザーは読み取り専用表示）。RN の `Modal` は Android では
  別ウィンドウ扱いで `windowSoftInputMode=adjustResize` が効かず、メモ欄がキーボードに
  隠れて入力内容が見えなくなる問題があったため `KeyboardAvoidingView`（`behavior="height"`）で
  包んで対応（2026-08-08）
  - **同じ穴が他の 2 つのモーダルにも残っていたので塞いだ（2026-09-13）。**
    `ReceiptReviewModal`（複数レシートの確認）と `CameraScreen` の手動入力モーダル。
    件数が多いほど下のカードが深くなるため、**複数登録時に金額・メモがキーボードに
    隠れて見えない**という形で出ていた。`KeyboardAvoidingView`（`behavior="height"`）＋
    `ScrollView` に `flex: 1` で、キーボードぶんだけ表示領域が縮むようにしてある。
    縮めば ScrollView の可視範囲から外れるので、Android 側がフォーカス中の入力欄を
    自動でスクロールして見せてくれる（縮まないと「画面内にある」と判断され動かない）。
  - **`Modal` の中に入力欄を置くときは、必ずこの対策が要る。** 新しいモーダルを足すときは
    `KeyboardAvoidingView` で包むこと。`ReceiptReviewModal` ではフッター（登録ボタン）も
    中に入れて、キーボードが出ている間はその上に載るようにしてある。
- 代理入力（`proxy_camera` / `proxy_manual`、一覧で緑背景＋代理バッジ）。
  相手の候補は**シートに実際に入っている名前**から拾う（下記「代理入力の相手の集め方」参照）
- **固定費の月初自動作成**（下記参照）
- **初回起動時のユーザー名入力**（`screens/UserSetupScreen.tsx`、2026-10-03。下記参照）
- サインイン画面（`screens/HomeScreen.tsx`）は 💰 ロゴ＋「Bud-Rec」＋緑の Google サインインボタン（v1.6.2。2026-10-04 EAS ビルドの APK で実機確認済み）
- 設定: 端末ユーザー名、Gmail 連携、カテゴリ追加/削除、サインアウト
- **デモモード**（外部にアプリを見せる用。**現在は導線を非表示。** 下記参照）
- **通信エラーへの耐性**: 429/5xx の自動リトライ、送れなかった書き込みの退避と自動再送、
  一覧の読み込み失敗時の再試行バナー、未送信の追加行の「送信待ち」表示、
  **一覧読み込みのオフラインキャッシュ**（下記参照）
- **ErrorBoundary**: 描画中に落ちても白画面にならず、その場で再試行できる（下記参照）
- UI デザイン刷新済み（背景 `#f2f4f7` / プライマリ `#2e7d32` / カード角丸 16–20）
- アプリアイコン: 緑グラデーション角丸＋💰絵文字

### 初回起動時のユーザー名入力（`screens/UserSetupScreen.tsx`、2026-10-03）

端末のユーザー名は端末ローカル（Storage）にしか無いので、**再インストールすると未設定に戻る**。
以前は未設定のとき既定値 `'夫'` として扱っていたため、インストール直後の起動で Gmail 取り込みが
走ると**夫名義のレコードが勝手に作られていた**（過去ぶんは手で修正済み）。

- `UserService.isUserNameSet()` が「Storage に名前が入っているか」を返す。
  `getCurrentUserRaw()` は**未設定時の既定名をキャッシュしない**。キャッシュすると
  `isUserNameSet()` が常に true になって判定が壊れる。
- `App.tsx` はサインイン済みでも名前が未設定なら `UserSetupScreen` を出し、
  保存されるまでタブ画面へ進ませない。**その間は `flushWriteQueue` も Gmail 取り込みも
  走らせない**（`syncPending` の依存に `userNameSet` を入れてある）。
- 名前は設定画面からいつでも変更できる（従来どおり）。
- **入力欄がキーボードに隠れていた**（v1.7.0 で発覚、v1.7.1 で修正。未検証）。`app.json` が
  `edgeToEdgeEnabled: true` のため、**モーダルでない通常画面でも Android の adjustResize で画面が縮まない**。
  `KeyboardAvoidingView` の `behavior` を Android でも `'height'` にした。入力欄を持つ画面を足すときは
  モーダルかどうかに関係なくこの対策が要る。

### 代理入力の相手の集め方（`SheetsService.getUniqueUsersRaw`）

**ユーザー名の共有マスタは存在しない。** `_settings` シートはカテゴリ専用で、端末のユーザー名は
端末ローカル保存。そのため相手の名前を知る手段は「シートに実際に記録があること」だけになる。

当月シートの C 列（user）だけを見ていたため、**相手がその月にまだ 1 件も記録していないと
「他のユーザーが見つかりません」になり代理入力が使えなかった**（月が替わった直後は毎月この状態）。
2026-10-03 に、当月で **1 人分しか集まらなかったときだけ前月シートも読む**ようにした。

- 2 人分揃っている通常時は読み出しが増えない（前月は読まない）。
- 前月シートが無ければ何も足さずに終わる（`readUsersFromSheet` が例外を飲む）。
- それでも 2 か月続けて相手の記録が無ければ出ない。→ **v2.0.0 で解消**: 各端末がサインイン時に
  自分のユーザー名を `_users` シートに登録し（`SheetsService.registerUser`。名前を変えたら旧名の行を書き換える）、
  `getUniqueUsersRaw` がそれも合わせて返す。

### 固定費の月初自動作成の仕組み
1. `SummaryScreen` 起動時に 1 回だけ `checkAndApplyRecurring()` を実行
2. `PreferencesService.getRecurringAppliedMonth()`（**端末ローカル**）が当月と一致すれば
   何もしない。これは「起動のたびに通信しない」ための目印にすぎない
3. `SheetsService.applyRecurringEntries()` が **`_config` の `recurring_applied_month`**（共有）を見る。
   当月と一致すれば他端末が済ませているので 0 を返す。**こちらが正**
4. 一致しなければ、**コピーする前に**その値を当月にして書く（先に確保する）。
   失敗したら消してから投げ直す（残すと今月ぶんが永久に作られない）
5. **前月シート**の `recurring && !deleted` 行を当月へコピー
   - タイムスタンプ = `YYYY/MM/01 00:00:00`、`source: 'recurring'`
   - `excluded`/`confirmed`/`deleted` は false にリセット、`rowIndex`/`sheetName` はクリア
   - `recurring: true` は維持されるので翌月以降も連鎖する
6. 重複防止キー = `store|category|user|amount`（当月の `source === 'recurring'` 行から構築）
7. 作成件数 > 0 なら一覧を再読み込み

**フラグを端末ローカルではなく共有に置く理由**は12 章「固定費の月初コピーを端末間で
二重に作らない」を参照（2 台が月初にほぼ同時に起動すると二重に作られていた）。

### Gemini モデルの動的解決（`providers/geminiModels.ts`）
モデル名をコードに固定すると、提供終了・無料枠 0・リージョン非対応になった瞬間に壊れる。
そのため ListModels で**そのキーで今使えるモデル**を取得して選ぶ。

- 優先順: `gemini-flash-lite-latest` → `gemini-flash-latest` → `gemini-2.5-flash-lite` →
  `gemini-2.5-flash`。先頭 2 つは Google が中身を差し替えるエイリアスなので世代交代に自動追従する。
- 優先リストが全滅しても、一覧から `flash-lite` → `flash` → `pro` の順、
  同種別なら**名前の降順（新しい世代優先）**で自動選択する。
  image / tts / audio / embedding / robotics / computer-use / deep-research / omni は除外。
- 解決結果は端末に 24 時間キャッシュ（OCR のたびに一覧を引かない）。
- 呼び出しが **429（無料枠切れ）/ 404（モデル無し）** で落ちたら、そのモデルを除外して
  選び直し、**最大 3 モデルまで**試す。それ以外のエラーは即座に投げる。

**2026-07-30 実測（このキー）**: `gemini-flash-lite-latest` / `gemini-flash-latest` /
`gemini-2.5-flash` / `gemini-3.5-flash-lite` は 200。**`gemini-2.0-flash` と
`gemini-2.0-flash-lite` は 429 RESOURCE_EXHAUSTED**（モデルは存在する。無料枠が 0）。
`gemini-2.5-flash` も存命。つまり他プロジェクトで言われた「2.5 が提供終了」は誤りで、
実体は**クォータ切れ**。モデル名を新しくするだけでなく、429 で別モデルに逃げる作りが要る。

### 再ログインを減らす対策（`services/AuthService.ts`）
アプリ側は以下まで対応済み。**これでも直らない場合の本命は Google Cloud Console の
OAuth 同意画面の公開ステータス**（「テスト」のままだとリフレッシュトークンが 7 日で失効する）。

- リフレッシュは **single-flight**。起動直後は一覧読み込みと Gmail 取り込みが同時に走り、
  同じリフレッシュトークンで並行更新して片方が失敗 → サインアウト、という事故が起きうる。
- **一時的な失敗でトークンを消さない。** `invalid_grant` / `invalid_client` /
  `unauthorized_client` のときだけ消す。通信断や 5xx では `TransientAuthError` を投げる
  （`AuthError` とは別クラス。画面側はアラートだけ出してサインイン状態を維持する）。
- `isSignedIn()` は通信できなかっただけならリフレッシュトークンの有無で判定する（オフラインで落とさない）。
- Sheets/Gmail は **401 を 1 回だけ強制リフレッシュして再送**（`refreshAccessTokenNow()`）。
  期限内でも Google 側で失効しているケースを拾う。
- ネイティブの `prompt: 'consent'` は**外さないこと**。付けないと 2 回目以降の
  サインインでリフレッシュトークンが返らず、1 時間ごとに再ログインになる。

### 複数レシートの一括読み取り（`providers/AIProvider.ts`）

レシートを並べて 1 枚に収めて撮ると、写っている枚数ぶんの行を作る。

- プロンプトで `{"receipts":[...]}` を返させ、`parseReceiptList()` が配列に直す。
  モデルが形を崩して `[...]` や裸のオブジェクトを返しても受け付ける。
- プロンプトでは「勝手に分割・合算しない」「折れ曲がって 2 段に見えるものは 1 件」
  「金額が読めないものは要素ごと省く」を明示している。
- **合計金額を読めなかったレシートは行を作らない**（`amount > 0` のものだけ採用）。
  1 件も読めなければ失敗扱い（下記「撮影と OCR の分離」の `failed`）。
- 途中の 1 件が書き込みに失敗しても残りは続け、件数だけトーストで伝える。
  ただし `AuthError` のときは即中断する（再サインインが要る状態では残りも必ず失敗するため）。
- **2 件以上読めたときは保存前に確認が要る**（`review` として「要確認」に入る。下記参照）。1 件のときは即保存。
- 手動入力モーダルは 1 件ぶんのみ。「要確認」一覧の「手入力」から開く。
  モーダルの画像（`components/ZoomableImage.tsx`）はスクロールさせず上部に固定し、
  ＋/− ボタンで 1〜4 倍に拡大して縦横にスクロールできる（Android の ScrollView はピンチズーム非対応のため）。

### 撮影と OCR の分離・裏での処理（`services/OcrWorker.ts`、2026-10-07、v1.8.0）

撮影すると画像を OCR 待ちに積むだけで、**すぐ次を撮れる**（一覧への自動移動もしない）。
OCR は `OcrWorker` がモジュール単位の状態で 1 枚ずつ順に処理するので、撮影・タブ切替・
ほかのアプリへの切替で止まらない。

- **フォアグラウンドサービス**（`react-native-background-actions`）で OCR 中だけ常駐通知
  「OCR 処理中 n / N 枚目」を出し、Android にプロセスを凍結・終了させない。
  処理ループは JS 側で回し、サービスは「生かしておく」ためだけに使う。サービスの起動に
  失敗しても前面にいる間は OCR が進む（裏に回ると JS のタイマーが止まるので進まない）。
  - サービスのタスクは自分では終わらせず `BackgroundService.stop()` で終わらせる。タスクが
    終わるとライブラリが自動で `stop()` を呼び、それが**直近に起動したサービス**に効くため、
    遅れて走ると次の回のサービスを止めてしまう。同じ理由で、止め終わるまで `running` を下ろさない。
  - 新アーキテクチャ（bridgeless）でこのライブラリの Headless JS サービスが動くかは実機未確認。
  - ライブラリのマニフェストには `foregroundServiceType` が無く、Android 14 以降は落ちる。
    `plugins/withOcrForegroundService.js`（config plugin）でサービスに `dataSync` を宣言し、
    `FOREGROUND_SERVICE_DATA_SYNC` 権限を足している。**このプラグインを外さないこと。**
  - 止めるときは起動の完了を待ってから止める（先に止めると後から起動が完了して残り続ける）。
- 画像ごとの状態は `ReceiptQueueService` が `<documentDirectory>/receipt-meta.json` に持つ:
  `queued`（OCR 待ち）/ `stopped`（中止）/ `failed`（2 回失敗）/ `review`（2 件以上読めて確認待ち。
  読み取り結果を `rows` に保存）。**撮影時の代理相手（`proxyUser`）もここに持つ**ので、
  後から代理入力を切り替えても撮影時の相手で記録される。状態の記録が無い画像
  （v1.7 以前に残ったもの）は `stopped` として扱う。
- **起動時（サインイン済み・ユーザー名設定済み）に `queued` だけ自動で再開する**（App.tsx）。
  中止・失敗・確認待ちは勝手に処理し直さない。シートへ登録した直後・画像を消す前に
  アプリが終了されると、再開時に同じ行がもう一度登録されうる（重複警告で気づける）。
- **中止**は、処理中の 1 枚と、その時点の OCR 待ちをすべて `stopped` にする。中止の後に
  撮ったものは普通に処理される。処理中の 1 枚は、処理側が手を離した時点で `stopped` にする
  （先に変えると、シートへの書き込み中に「要確認」へ出て、手入力・破棄と書き込みがぶつかり
  二重登録になる）。OCR が返った後に中止されたら書き込まない。書き込みが始まっていたら最後まで行う。
- 認証切れは `queued` のまま止めて `auth-failed` を出し、App がサインアウトさせる。
  再サインイン後の起動処理で続きから流れる。
- `stopped` / `failed` / `review` は撮影画面の「要確認 N 件」バナーに出る。押すと
  `screens/PendingReceiptsModal.tsx`（サムネイル付き一覧）が開き、行ごとに
  再開 / 手入力 / 確認（`review`）/ 破棄、上部に「すべて再開」、下部に「すべて破棄」（2 段階確認。
  OCR 待ちには触らない）。
- 1 件登録できるたびに App のトーストを差し替えて出す（4 秒）。一覧タブ以外では「一覧へ」ボタン付き。
  撮影タブ以外では上部のバナーに「OCR処理中 n/N」を出す（撮影タブは画面下部に中止ボタン付きで出す）。
- 画面に依存しない処理（OCR → 行の組み立て → 保存）は `services/ReceiptProcessing.ts` に寄せた。

### 読み取り結果の確認と「前回の登録」（`screens/ReceiptReviewModal.tsx`）

1 つのモーダルを 2 通りに使う。行の追加はできない（読めなかったレシートは撮り直す）。

**`confirm`（保存前）** — 1 枚の画像から **2 件以上**読み取れたときに出る。1 件なら従来どおり
即保存で確認は挟まない。日時・店舗・カテゴリ・金額・メモをその場で直せる。

- 「登録しない」にした行は書き込まない。全部外して確定した場合は「このレシートは不要」と
  みなして画像ごと破棄する。
- 「閉じる」で抜けた場合は `review` のまま「要確認」に残るので、後から撮り直さずに確認できる。

**`edit`（登録後）** — 一覧の明細ヘッダー右「前回の登録」から開く。この端末で最後に登録した
行だけを集めて表示し、直すとそのままシートに反映される。

- 何を登録したかは `LastBatchService` が `<documentDirectory>/last-batch.json` に覚えている。
  **追加した時点では行番号が分からない**ため、行の内容（シート名・日時・店名・金額）をキーにして
  開くときにシートから探し直す。表示中の期間とは無関係に、登録した月のシートを直接読む。
- 触っていない行は書き戻さない（`isSameEntry` で判定）。
- 保存後は編集後の内容でキーを取り直すので、日時や金額を直しても次回また開ける。
- 行が見つからないとき（削除された・他端末で内容が変わった）はその旨を出して何もしない。
- デモモード中はボタンを出さない。

日時の入力は `2026/08/07 12:34` のような表記を受け付けて `YYYY/MM/DD HH:MM:SS` に整える
（`normalizeTimestampInput`。区切り・ゼロ埋め・秒の省略を許し、実在しない日時は弾く）。

**精度の注意**: 並べる枚数が増えるほど 1 枚あたりの解像度が落ちる。対策として
`mediaResolution: MEDIA_RESOLUTION_HIGH` と撮影 `quality: 0.85` を入れてある（下記参照）。
それでも読めない場合は枚数を減らす。**実機での精度は未検証**（何枚まで実用かはこれから確かめる）。

### OCR の精度設定（`providers/GeminiProvider.ts`）

`generationConfig` に渡しているもの:

- `temperature: 0.1`
- `responseMimeType: 'application/json'` ＋ **`responseSchema`**（`AIProvider.ts` の
  `RECEIPT_LIST_SCHEMA` / `EMAIL_RECEIPT_SCHEMA`）。出力の形が固定され、パース失敗と項目欠落が
  消える。**値の正しさは保証しない**ので、日付の検証は下記のとおり別途行う。
- **`mediaResolution: 'MEDIA_RESOLUTION_HIGH'`**（画像のときだけ。メールはテキストなので付けない）。
  小さい文字の読み取りが上がる。複数レシートを 1 枚に収めた画像では、既定のままだと縮小されて読めない。
  古い世代のモデルは 400 を返すので、その場合は指定を外して同じモデルで 1 回だけ再送する。
- 撮影は `quality: 0.85`、ギャラリー選択は `0.9`（JPEG 圧縮で文字が潰れると誤読になる）。

**モデルは既定で `gemini-flash-lite-latest`**（一番安く、一番誤読しやすい）。精度がどうしても
足りなければ `PREFERRED_MODELS` の先頭を `gemini-flash-latest` に入れ替える。
無料枠の消費とレイテンシは増える。

### 日付の扱い（`AIProvider.normalizeDateString` / `CameraScreen.acceptableDate`）

以前は `/^\d{4}-\d{2}-\d{2}$/` の厳密一致で、外れると**黙って撮影日に化けていた**。
モデルは指示した形式を普通に外すので、2 段階に分けてある。

1. `normalizeDateString()` が表記を `YYYY-MM-DD` に正規化する。受け付けるのは
   `2026-4-7` / `2026/04/07` / `2026.4.7` / `2026年4月7日` / `令和8年4月7日` / `R8.4.7` /
   `26-04-07` / `4/7`（年が印字されていないレシート → 今年。未来になるなら前年）。
   **存在しない日付（`2026-02-30` など）はここで空文字にする。**
2. `acceptableDate()` が採用可否を決める。**未来日**（有効期限・次回来店期限の誤読）と
   **400 日より古い日付**（年の誤読）は捨てて撮影日に寄せる。そのまま書くと別の月シートに
   入ってしまい、一覧から消えたように見えるため。

プロンプト側でも「有効期限・ポイント有効期限・次回来店期限を購入日と取り違えない」
「和暦は西暦に直す」「年が読めなければ月日だけ返す（推測で補わない）」を明示している。

### 通信が失敗したときのふるまい（`services/httpRetry.ts` / `services/WriteQueueService.ts`）

Sheets / Gmail は 429（クォータ超過）や 5xx を普通に返す。3 段構えで耐える。

**1. 自動リトライ（`httpRetry.ts`）**
- 対象は 429 / 500 / 502 / 503 / 504 と、通信断・タイムアウト。最大 3 回再送。
- **レスポンスが返ってきた 429・5xx はメソッドを問わず再送する。** サーバーが処理を拒否した
  ことが確定しているので、`:append` を投げ直しても二重登録にならない。
- **レスポンスが無い失敗（通信断・タイムアウト）は GET / PUT だけ再送する。** 届いたかどうか
  分からないため、POST を投げ直すと同じ行が 2 行できうる。ここで諦めた分は下の 3 が拾う。
- 待ち時間は `Retry-After`（**秒指定のみ**解釈。日付形式は Hermes の日付解析に頼らないため無視）
  を優先し、無ければ 500ms から倍々＋ジッター（上限 8 秒）。
- Sheets は axios インターセプタ、Gmail は `withRetry()` でラップ。Sheets では
  **401 の再認証インターセプタより後に登録すること**（401 を先に処理させるため）。

**2. リクエスト数そのものを減らす**
- シート名一覧を 15 秒だけキャッシュする。1 行追記するたびに「そのシートが存在するか」を
  問い合わせていたのをやめた。シートを作ったら `invalidateSheetNames()` で必ず捨てること。
  取りこぼし（他端末が直前に作った等）は addSheet の「既に存在する」失敗を拾って吸収する。
- 全期間表示の月別読み出しは 4 並列まで（従来は全シート同時に投げていた）。

**3. 書き込みの退避キュー（`WriteQueueService.ts`）**
- リトライしても送れなかった書き込みを `<documentDirectory>/pending-writes.json` に溜める。
  対象は追加・編集・フラグ更新・削除・固定費切替の 5 操作。SecureStore は大きな値を
  保存できないことがあるためファイルに置く（認証情報は含まない）。
- 退避するのは一時的な失敗（429 / 5xx / 通信断 / 認証切れ）だけ。400 系はそのまま投げる。
- 退避したときは `QueuedWriteError` を投げる。**画面側はこれを「失敗」ではなく
  「未送信のまま受理」として扱い、楽観的更新を巻き戻さない。** `AuthError` だけは元のまま
  投げてサインアウトさせる（キューは残るので再ログイン後に自動で流れる）。
- 再送は App のサインイン直後とフォアグラウンド復帰時に、**Gmail 取り込みより先に**走る。
  一覧のバナー（タップで即送信）と設定画面の「未送信の変更」からも実行できる。
- 1 件失敗したらそこで止める（同じ行への操作の順序を崩さないため）。送っても直らないと
  判断した失敗は `permanent` を立てて自動送信からは飛ばし、設定画面で破棄できるようにする。
- 固定費の月初コピーは、退避された場合も「作成済み」として先へ進める。ここで中断すると
  適用済みフラグが立たず、次回起動時に未送信ぶんと二重に作ってしまうため。
- **退避された追加行は「送信待ち」として一覧の先頭に重ねて表示する**（`SummaryScreen.tsx` の
  `pendingAppendRows`。2026-08-07）。サーバー側の行番号がまだ無いため実データの `rows` には混ぜず、
  表示専用の `DisplayRow`（`pendingWriteId` 付き）として FlatList にだけ渡す。現在の表示範囲
  （月/年/全期間）と自分の行（代理入力含む）に絞り込む。編集・トグル操作は不可（送信後に通常の行として
  現れてから行う）。送信できて一覧から消えたら通常の `rows` 側に反映される。
- タイムアウトで退避したものは「実は書けていた」可能性がある。再送すると重複しうるので、
  設定画面から内訳（操作内容・失敗理由・失敗回数）を見て個別に破棄できるようにしてある。

**4. 一覧読み込み失敗時の再試行バナー（`SummaryScreen.tsx` の `loadError`）**
- 上記 1〜3 で救えなかった読み込み失敗（`getRowsForRange` 等）は `Alert.alert` に加えて
  赤いバナーを常時表示する。引き下げ更新でも再取得できるが、それに気づかない・失敗に気づかない
  利用者向けに、タップで即再試行できるボタンを兼ねたバナーを置いた。
- 読み込みに成功した時点（引き下げ更新含む）で自動的に消える。

### ErrorBoundary（`components/ErrorBoundary.tsx`）

描画中に例外が起きると React はツリー全体をアンマウントするため、以前は画面が真っ白になり
アプリを再起動するしか手が無かった。App 全体とタブ単位の二重で囲んである
（一覧画面が落ちても撮影タブは使える）。エラー文言・再試行ボタン・スタックトレース
（コピー可。実機で原因を追う唯一の手がかり）を表示し、再試行では子ツリーの key を
変えて作り直す。

**イベントハンドラ内と非同期処理の例外は React の仕様上ここでは拾えない。**
そちらは従来どおり各画面の try/catch が担当する。

### デモモードの仕組み（`services/DemoService.ts`）

> **現在は導線を畳んである（2026-08-29）。** 利用期間が終わったため
> `DemoService.DEMO_MODE_AVAILABLE = false` にしてあり、設定画面の ON/OFF ボタンと
> 設定パネルは表示されない。**機能そのものは一切削っていない**ので、また外部に見せる
> 機会が来たら**このフラグを true に戻すだけ**で以下がそのまま復活する。
>
> - フラグが false の間は `loadConfig()` が `enabled` を強制的に false にする。
>   導線が無い状態でデモに入ったままだと解除する手段が無くなるため。
>   **Storage の保存内容は書き換えない**ので、表示名対応表・カテゴリ別合計・倍率などの
>   設定は残ったままで、フラグを戻せば以前の状態で使える。
> - 設定画面の読み込みでも、デモ専用の `getUniqueUsersRaw()` / `getRowsRaw()` を呼ばなくなる
>   （導線が無いのに Sheets を余分に読まないため）。
> - `SheetsService` / `GmailService` / `SummaryScreen` などの `isDemo()` 分岐は残してある。
>   フラグが false の間は常に「デモではない」経路を通るだけで、動作は変わらない。

以下はフラグを戻したときのふるまい（実装は現存する）。

設定画面いちばん上の丸い色付きボタン（テキストラベル無し）で ON/OFF。設定は端末ローカル（Storage）に保存。

- **設定内容（表示名対応表・カテゴリ別合計・倍率・店名ぼかし・メモ非表示）は
  ON/OFF ボタンを押した直後だけ表示する**（`SettingsScreen.tsx` の `panelOpen`、2026-08-08）。
  `demo.enabled` は端末に永続化されるが `panelOpen` は画面を開くたびに `false` にリセットされる
  コンポーネント内 state なので、デモが ON のまま設定画面を開き直しても中身は見えない。
  横から画面を覗かれても「デモモードという機能がある」こと自体が分からないようにするための対策。
  再度中身を見る/直すには ON/OFF ボタンをもう一度押す（デモの ON/OFF 自体も切り替わる）。
- **未送信キューの「送信待ち」行・オフラインキャッシュはどちらもデモ中は出さない**（2026-08-09、
  レビューで発覚した抜け漏れ）。`pendingAppendRows`（`WriteQueueService` 由来）はマスクを
  一切通らない生データのため `demoMode` なら空配列にする。`RowsCacheService` はデモ中の
  取得結果（偽名・偽金額）を保存すると次にオフラインで開いたとき本物のデータとして
  出てきてしまい、逆に実データのキャッシュが残っているとデモ中オフラインで生データが
  漏れるため、**デモ中は保存も読み出しも行わない**（`SummaryScreen.tsx` の `loadRows` 内
  `isDemo` フラグ）。
- **マスキングは読み出しの出口だけ**でやる。`SheetsService.getRows` / `getUniqueUsers` /
  `UserService.getCurrentUser` が返す値を差し替えるので、画面側はデモモードを知らない。
- 名前 = 設定画面の対応表（実名 → 表示名）。未設定の名前は `ユーザーA`〜`H` に自動割当。
- **カテゴリ別の合計金額 = 設定画面で直接指定できる**（`categoryTotals`）。
  当月の実合計を隣に出すので、それを見ながら見せたい額を入れる。指定したカテゴリは
  倍率・ジッターを使わず `指定額 ÷ 実合計` で明細を比例配分し、丸め誤差はカテゴリ内で
  一番大きい行に寄せて **合計が指定額ぴったり**になるようにする。
  合計の定義は画面のカテゴリ別カードと同じ（除外行を含めない `countedAmount` の合計）。
  マスクはシート単位なので **指定額は「1 か月あたり」の意味**になる（年/全期間表示では月数倍）。
  実合計の取得には `getRowsRaw()`（マスクしない生データ）を使う。
- 金額（合計を指定していないカテゴリ） = 倍率（×0.5〜×2）＋**行内容のハッシュから決まる ±20% のジッター**。
  同じ行はいつ見ても同じ偽金額になる（リロードで金額が動くと不自然なため）。
  `amount` と `countedAmount` には同じ倍率を掛ける（一部計上の比率を壊さない）。
  - **倍率がちょうど 1 のときはジッターを乗せない**（2026-08-14）。以前は ×1 を選んでも
    ±20% ずれるため「1 倍にしたのに金額が合わない」という分かりにくさがあった。
    ×1 は「このカテゴリは実額のまま見せる」の意味になる。
  - **カテゴリごとに倍率を変えられる**（`categoryScales`、2026-08-14）。未指定のカテゴリは
    共通の `scale` を使う。優先順は **`categoryTotals`（合計の直接指定） > `categoryScales` > `scale`**。
    設定 UI は導線ごと畳んであるので、復活させるときは `SettingsScreen` 側の作り直しが要る
    （`DemoService` 側の実装は現存する）。
- 店名ぼかし（既定 OFF）・メモ非表示（既定 ON）は個別スイッチ。
- **デモ中の書き込みはスプレッドシートに一切届かない。** メモリ上のオーバーレイ
  （追加行 + `sheetName:rowIndex` キーのパッチ）に溜め、`getRows` の最後で重ねる。
  → 追加・編集・削除・トグルの実演はできるが実データは汚れない。アプリ再起動で消える。
- デモ中は Gmail 取り込み・固定費の月初コピー・カテゴリ変更・設定変更を停止する
  （固定費は「適用済み」フラグも立てないので、デモ解除後に改めて走る）。
- ~~一覧の合計カード右上に小さく `DEMO` バッジが出る~~ → **削除済み（2026-08-14）。**
  デモと分かる表示を人に見せたくないため。付けっぱなし防止の役割は失われるので、
  導線を復活させるときは代わりの気付き方（設定画面で確認する等）を考えること。
- 実名を触る画面（設定のユーザー名欄、デモ対応表）は `getCurrentUserRaw()` /
  `getUniqueUsersRaw()` を使う。**ここを `getCurrentUser()` にすると、
  デモ表示名を実名として保存してしまう**ので注意。

**未対応**: 過去データのタイムスタンプ遡及修正（複数シートの履歴書き換えになるため見送り）。
遡及は「前月 → 当月」の 1 世代分だけ初回起動時に自動適用される。

## 6. ビルド・配布

> **2026-10-04: GitHub Actions のビルドが 20 秒以内に失敗していた。** `android-actions/setup-android@v3` が
> 既定で入れる SDK の `tools` パッケージが提供終了し、`Failed to find package 'tools'` で止まっていた。
> `with: packages: 'platform-tools'` を指定して修正済み（v1.7.0 のコミット）。ワークフローの変更は
> PAT の制約で push できないことがある（セクション 7）。直るまでのビルドは EAS（`preview` プロファイル）で行う。

`.github/workflows/build-apk.yml` が `claude/reduce-google-relogin-MCMj8` /
`main` への push、または手動実行（workflow_dispatch）で走る。所要 **約 26 分**。

流れ: checkout → Node 22 / Java 21 / Android SDK → `npm ci` → `.env` 生成 →
`.env` 検証 → `expo prebuild --platform android --no-install` → キーストア準備 →
`./gradlew assembleRelease` → Artifacts `bud-rec-release` にアップロード（14日保持）

APK は Actions の該当 run ページの Artifacts からダウンロードする。

### 必須の GitHub Secrets（すべて設定済み）
```
EXPO_PUBLIC_GEMINI_PROXY_URL   （2026-11 から。Gemini のキーは入れない。EXPO_PUBLIC_GEMINI_API_KEY は削除する）
EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID
EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB
EXPO_PUBLIC_SPREADSHEET_ID
```
`EXPO_PUBLIC_*` は Metro バンドル時に JS へ埋め込まれる。**シークレット未設定だと空文字になり、
Google 側で「Missing required parameter: client_id / エラー400」になる。**
`Verify .env keys and value lengths` ステップが各キーの文字数だけをログに出す（値は出さない）ので、
`0 chars` が出ていたらシークレット未設定と判断できる。

### 注意: 毎回インストールし直しが必要
`ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD`
が未設定なので、ビルドごとに `keytool` で新しいキーストアを生成している。
→ 署名が毎回変わるため、**新しい APK を入れる前に旧アプリをアンインストールする必要がある**。
アンインストールすると SecureStore ごと消えるので **Google 再ログインも毎回発生する**。

> **2026-07-30 決定: 恒久キーストアは採用しない。**
> 利用者が 2 人だけなので、更新のたびに「アンインストール → インストール → 再ログイン 1 回」で
> 運用する。キーストアと鍵パスワードを失うと二度と同じ署名で更新できなくなるため、
> その管理リスクを負うほどの利点が無いという判断。**この方針を再提案しないこと。**
> ワークフロー側は Secrets があればそちらを使う実装のままなので、方針が変わればいつでも切り替えられる。
> なお公開ステータスを本番にしたので、この再ログインは「インストールごとに 1 回」であって
> 7 日ごとに切れるわけではない。

### リンクを送るだけで配布したい場合（EAS internal distribution）
※ 現状は 2 人で使うだけなので未使用。外部に配る話が出たときの選択肢として残しておく。
`eas.json` に `preview`（`distribution: internal` / APK）と `production`（AAB）を定義済み。
`eas build -p android --profile preview` を通すと expo.dev のインストールページ URL と QR が発行され、
リンクを送るだけで入る。署名鍵は EAS 側が保持するので**毎回同じ署名＝上書き更新でき、
ログイン状態も維持される**（GitHub Actions の使い捨てキーストア問題が消える）。

事前に必要なもの:
- `app.json` の `extra.eas.projectId`（コミット済み）
- EAS 環境変数を `preview` 環境に 4 つ登録: `eas env:create --environment preview --name EXPO_PUBLIC_...`
  （`.env` は EAS のビルドサーバーには存在しないため必須）。2026-11-07 から `EXPO_PUBLIC_GEMINI_PROXY_URL`・`EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID`・
  `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`・`EXPO_PUBLIC_SPREADSHEET_ID`（Sensitive）。ビルド起動時の表示「loaded from the "preview" environment: …」に 4 つ並ぶか見る

**リポジトリは public なので、GitHub Releases に APK を置くのは避ける。**
APK には `EXPO_PUBLIC_GEMINI_API_KEY` が埋め込まれており、誰でも取り出せてしまう。
アクセス制御が必要なら Firebase App Distribution（テスター招待制）を使う。

### リリース（debug 不可の理由）
`assembleDebug` は Metro 開発サーバー前提で JS をバンドルに含めないため使えない。
必ず `assembleRelease` を使う。

## 7. 開発環境の制約

### Windows ローカル（`C:\work\BudRec`）
- `kakeibo/node_modules` があるので **`npx tsc --noEmit` がそのまま通る（現状エラー 0 件）**。
  型チェックはここでやるのが速い。
- git remote は `origin` = `kamishirobdg/BudRec`。ブランチは
  `claude/reduce-google-relogin-MCMj8`。push すると 26 分の CI ビルドが走るので、
  push するかどうかは都度確認する。
- **`.github/workflows/` を含むコミットは push できない**（保存されている PAT に
  `workflow` スコープが無く `refusing to allow a Personal Access Token to create or
  update workflow` で弾かれる）。ワークフローを直したいときは GitHub の Web UI で
  編集するか、PAT に `workflow` スコープを付け直すこと。
  - キーストア分岐の `else` 側に、使い捨てキーストアで署名する旨の `::warning::` を出す行を
    v1.7.0 のコミットで足した（以前この制約で落としていたもの）。
- コンテナ側とズレるので、作業開始前に `git fetch origin` して差分を確認する。

### クラウドコンテナ（`/home/user/BudRec`）
- **`cd kakeibo && npm ci --no-audit --no-fund --ignore-scripts` を入れれば `npx tsc --noEmit` が通る**（2026-10-11 確認。数分かかる。
  エラー 0 件が正常）。以下は入れていないときの話。
- **`node_modules` が未インストール**。そのため `npx tsc --noEmit` は
  `TS2307 Cannot find module 'react'` / `TS17004 JSX` / `TS2591 process` などで数百件エラーになる。
  これらは既存の環境起因であり、コードの問題ではない。自分の変更だけ確認するには:
  ```bash
  npx tsc --noEmit 2>&1 | grep -E "対象ファイル名" | grep -v "TS2307\|TS17004\|TS6142\|TS2591"
  ```
  実質的な検証手段は GitHub Actions のリリースビルド。
- `gh` / `hub` CLI・直接の GitHub API は使えない。**GitHub MCP ツール（`mcp__github__*`）のみ**、
  対象は `kamishirobdg/budrec` に限定。
- コンテナは使い捨て。作業は必ず commit & push する。
- **コンテナ再作成直後はリポジトリのクローンが古い可能性がある。**
  作業開始前に `git fetch origin claude/reduce-google-relogin-MCMj8` して
  `git merge --ff-only` で最新に揃えること（今回これで実際にズレていた）。
- 画像加工は `pip3 install pillow` が必要（ImageMagick / node-canvas は無い）。
  絵文字は `/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf` を `embedded_color=True` で描画。
  グリフが固定 109px なので、**ラスタライズ後に getbbox → crop → LANCZOS で拡大**する。
- 外向き HTTPS はプロキシ経由。TLS 検証を無効化したり `HTTPS_PROXY` を外したりしない。
- **スプレッドシートは Google スプレッドシートの連携（`mcp__Google_Sheets__*`）で読める**（2026-10-16 接続）。
  スプレッドシート ID は**リポジトリに書かない**（public。`.env` の `EXPO_PUBLIC_SPREADSHEET_ID` に移した経緯がある）。
  Google ドライブの連携 `search_files` で `title = 'Bud-Rec' and mimeType = 'application/vnd.google-apps.spreadsheet'` を検索して得る。
  ツールは遅延読み込みなので、先に ToolSearch で
  `select:mcp__Google_Sheets__get_values` を読み込む。**セッション開始直後は接続中でツール名が `mcp__<UUID>__get_values` になっていて、
  この指定では見つからないことがある**（2026-10-16 夜。しばらくすると `mcp__Google_Sheets__*` に変わる）。見つからなければ
  `get_values` のキーワードで ToolSearch して、出てきた名前を使う。ドライブも同じ（`mcp__Google_Drive__search_files`）。Google ドライブの連携（`read_file_content`）はシートごとの先頭行の要約しか返さない。
  - 家計・食事・からだのデータが入っている。**読むのは作業に必要な範囲だけ**にし、中身をリポジトリ（public）に書かない
  - **書き込み（`update_values` / `append_values` / `batch_clear_values` / `update_spreadsheet`）はユーザーの明示の指示があるときだけ**。
    アプリの書き込みと競合しうる（行番号・rev の前提が崩れる）ので、原則はアプリ経由かユーザーが PC で行う

## 8. 未対応・次にやること

実機確認は新しい版から順に並べた。完了済みの対応の記録は 12 章「過去の対応記録」に移した（2026-10-17）。

### 実機確認
2026-10-17 に未確認分を ID 付きの一覧にした（Discord 用。クラウドセッションには Discord に送る手段が無いので、ユーザーに文面を渡した）。
G = v2.11〜2.16（G1 写真の判別・G2〜G3 レシートからの食事・G4 食事回数のペース・G5 提案・G6 成分表）、
F = v2.8〜2.10（F1〜F10。下の「v2.8〜2.10」と同じ順）、H = v2.17（H1 文字サイズ・H2 からだタブ・H3 サプリの塩・H4 提案の二重・H5 写真の 2 段読み（2026-10-22 追加、未送信））、
I = 以前からの未確認（I1 オフラインの灰バナー・I2 月初のヘッダー・I3 手入力の画像拡大）。以前の A3〜E6 は前回の一覧のまま。
返信は ID で来るので、この対応で読む。
#### v2.17 の実機確認（2026-10-16。Discord の一覧には未記載）
- v2.17.5（H5。Discord の一覧の後に追加）: レシートを数枚続けて撮って、すべて読み取れること（v2.16.0 で失敗していた分）。料理の写真で具材付きの料理名になること（G1 は v2.15.2 に戻したので、v2.17.5 を入れてから確認する）。料理の写真は 2 回呼び出すので、1 枚の処理が以前より少し長くなる
- v2.17.3: 端末の設定で文字サイズ（と表示サイズ）を最大にして、撮影・食事（1 日・推移・表示・サプリ）・からだ・一覧・設定と各モーダルを開く。
  文字が切れて読めない・ボタンが押せない・入力欄の数字が隠れる所が無いこと。下のタブの名前が読めること。
  見つかった所は画面名と場所を Discord に送る（固定の高さ・幅を残している所がほかにもありうる）
- v2.17.2: サプリの CSV に「クエン酸カリウム 100mg」の行があると、カリウムが約 36mg で入ること（以前は 100mg）。
  「卵殻カルシウム」のように表に無い名前は「その他の成分」に出ること。既に登録済みのサプリは自動では変わらない（同じ CSV を読み込み直すと、今日から新しい値になる。昨日までは前の値のまま。`importSupplements` の仕様）。
  2026-10-16 にスプレッドシート連携で `_supplements` を確認: 登録済みの 6 件にカリウムの値は無く、入れ直しは不要
- v2.17.2: 2 台で同じ人の名前を使っていて、月曜に両方で食事タブを開いても `_advice` に前の週の自動の提案が 1 行だけできること
- v2.17.1 では相手の記録の切り替えは保留中なので、**からだタブが v2.16.0 と同じ見え方であること**だけ確認する
  （`_activity` に相手の行があっても「自分 / 相手の名前」が出ないこと）
- 再開したときの確認項目（参考）: 本人が「見せる」を ON にした人だけ切り替えに出ること。相手を選ぶと歩数・睡眠・活動カロリー・体重と
  推移が相手の分になり、摂取カロリーは共有された食事の分だけになること。「連携する」と「睡眠と食事」の比較は相手のときは出ないこと

#### v2.11〜2.16 の実機確認（2026-10-10〜11。Discord の一覧には未記載）
- 自炊の料理・量り売りの食材で「成分表」の出どころが付くこと（Gemini が成分表の食品名を返すか）。設定画面の下に出典が出ること
- サプリ → CSV から読み込む → `private/supplements/supplements_import.csv` をスマホに置いて取り込み、6 件が登録されること（栄養素の数・備考）
- 今日の食事タブで「1/3 食のペースで判定」が出て、朝食だけで不足が並ばないこと。「表示」の食事回数
- コンビニで弁当を買ってレシートだけ撮る → 食事が登録されること（朝なら 12:00）。2 人分なら要確認で食べた人を選べること。
  その後に弁当の写真を撮っても二重にならないこと。「食べていない（在庫に戻す）」で在庫に戻ること
- 推移タブの「提案」を作る（記録 5 日以上）。内容が妥当か。「週ごとに自動」ON で前の週の提案ができること
- 写真の判別（v2.16）: チャーシュー麺・カツカレーなどトッピング付きの料理名で記録され、カロリーが妥当なこと。外食の大盛が反映されること。
  Gemini の無料枠（flash）が足りているか（枠切れで lite に落ちると console に出る）

#### v2.8〜2.10 の実機確認（2026-10-09。Discord の一覧には未記載）
- 食事タブ: 1日（栄養の表・不足/適正/過剰・サプリのスイッチ・その日の食事）、推移（7/30 日のグラフ）、「表示」（生年月日・性別・活動量（自動）・表示する栄養素・目標）
- 自分の食事と共有された食事だけが出ること。編集画面の「〇〇と共有」で切り替えると相手の端末の見え方が変わること
- サプリの登録（ラベルを撮って読む）と、量を変えたとき過去の日の合計が変わらないこと
- からだタブ: 「連携する」→ 歩数・睡眠・活動カロリー・体重が出ること、`_activity` に行ができること、睡眠と食事の比較（30 日分たまったら）
- 食事の編集の「栄養を直す」「表示を撮る」（何割・何粒・何 g）。保存後に同じ商品を撮ると、その値で計算されること
- 在庫の「表示を撮る」
- 一覧・食事タブを開いたときに、前の内容がすぐ出て、あとから最新になること

#### 実機確認の状況（2026-10-08 更新。残りの一覧は Discord に再送済み）
- 確認済み: A1・A2（撮影の連続・トースト）、B1（レシートと料理の振り分け）、C1（圏外の購入回数）
- B10・B12 は要望が出たので作り直す（仕様書 §11「1 日ごとの栄養管理」）
- 残り: A3〜A8、B2〜B9・B11・B13、C2〜C6、D1〜D5、E1〜E6（v2.3.3〜v2.7 の追加分）

#### v2.3.3〜v2.5.1 の実機確認（Discord の確認リストには未記載 → E1〜E3 として送付済み）
- 名前の入力画面に、支出の記録に出てくる名前も並ぶこと（_users に無くても）。その名前を押すと確認が出ること
- 設定の「写真の保存期間」を変えると、古い写真が消えること（既定は無期限）
- 「食事」タブの 日・週・月 の切り替えと、「表示」から栄養素・1 日の目標値を選べて、相手の端末でも同じ表示になること

#### 動作確認待ち
- [x] 初回起動時のユーザー名入力・代理入力の前月参照・デモ導線の非表示
  （2026-10-03 完了。v1.6.1 の APK で確認。問題なし）
- [x] **モーダル内のキーボード隠れ対策（2026-09-13 修正。2026-10-03 実機確認済み。問題なし）**。複数レシートを読み取って
  確認モーダルを開き、**いちばん下のカードの金額・メモをタップして、入力中の文字が
  キーボードに隠れずに見えること**。登録ボタンがキーボードの上に出ること。
  OCR 失敗時の手動入力モーダルでも同様に確認する
- [x] OAuth サインイン・カテゴリ人別トグル・固定費月初自動作成の実機確認（2026-08-02 完了）
- [x] リトライ / 未送信キュー / ErrorBoundary の実機確認（2026-08-07 完了。問題なし）
- [x] 複数レシート一括読み取りの実機確認（2026-08-07 完了。**4 枚までは問題なく取り込めることを確認**。5 枚以上は未検証）
- [x] 読み取り結果の確認モーダル・「前回の登録」の実機確認（2026-08-07 完了。問題なし）
- [x] 読み込み失敗時の再試行バナー・未送信追加行の「送信待ち」表示の実機確認（2026-08-07 完了。問題なし）
- [x] 検索・ページネーション・スクロールボタン・キーボード回避の実機確認（2026-08-12 完了。問題なし）
- [x] 全体レビューでの修正 10 件の実機確認（2026-08-12 完了。問題なし）
- [ ] **異常系だけ未確認**（通常操作では踏まないため上記の確認では通っていない）:
  - オフラインキャッシュ（機内モードで一度開いた範囲を開き直し、灰バナーが出るか）
  - 一括処理の途中でセッションが切れた場合に Alert が 1 回で止まるか
  - ~~デモ ON のまま未送信キューが残っているときに設定画面・一覧に実データが出ないか~~
    → **デモの導線を畳んだので当面は踏めない**（2026-08-29）。`DEMO_MODE_AVAILABLE` を
    true に戻して再開するときに確認する
- [x] OCR の「中止」ボタン（2026-08-12 実装。2026-10-04 実機確認済み）
- [ ] **撮影と OCR の分離・フォアグラウンドサービス（2026-10-07 実装、v1.8.0。未検証）**:
  - 続けて数枚撮れること（OCR 中も撮影ボタンが押せる。一覧へ自動で移らない）
  - 1 枚ずつトーストが出て「一覧へ」で一覧に移れること
  - OCR 中にほかのアプリへ切り替えても、通知に「OCR 処理中」が出て処理が進むこと
  - OCR 中にアプリを完全に終了 → 起動で OCR 待ちの続きが自動で流れること
  - 複数枚を中止 → 「要確認」に中止として並び、再開・手入力・すべて再開・破棄が効くこと
  - 2 件以上読める画像 → 「要確認」の「確認」から確認画面が開き登録できること
  - 代理入力中に撮った画像が、代理入力を切った後でも代理相手で記録されること
- [ ] 手動入力モーダルの画像拡大（2026-10-04 実装、v1.7.0。未検証）。画像が上部に固定され、
  入力中（キーボード表示中）も見えること。＋/− で拡大し、縦横にスクロールできること
- [ ] 月シートのヘッダー書き込み（2026-08-12 修正）。**月が変わって最初の 1 件を登録したとき、
  ヘッダー行と明細行が正しく並ぶか**（通常経路も通るので次の月初に要確認）
- [x] 固定費の月初コピー（2026-08-12 修正。2026-10-04 時点で問題なく動いていると確認）。判断が `_config` 側に移ったので、
  **通常経路（月が変わって初回起動したとき固定費が 1 セットだけ作られる）が要確認**。
  `_config` に `recurring_applied_month` の行ができることも見ておく
- [x] 未送信キューと直接書き込みの整合（2026-08-12 実装。2026-10-04 実機確認済み）。機内モードで
  ある行の除外をトグル → 通信を戻す → **送信せずに**同じ行のメモを編集して保存 →
  未送信バナーから送信 → **除外もメモも両方残っている**ことを確認する
  （直っていないと、後から流れたキューがメモを消す or 除外が元に戻る）

#### 食事・栄養記録（設計中）
- 仕様書: **`docs/meal-nutrition-spec.md`**。決定事項・データモデル・段階・未決事項はそちらを正とする。
- [x] 段階 1（支出行の ID・品目の構造化保存・レシート写真を端末に残す）実装（2026-10-07、v1.9.0）
- [x] 段階 2（食事の記録・推定・共有写真・同時編集の検出・推定待ちのバッチ再処理）実装（2026-10-07、v2.0.0）。
  何を入れて何が残っているかは仕様書 §8.6
- [x] 撮影の種類選択の廃止・在庫・食品データ・端末からの名前選択（2026-10-08、v2.1.0。仕様書 §8.7）
- [ ] **v2.1.0 の実機確認**（段階 2 の確認も兼ねる）:
  - 撮影画面に切り替えが無く、レシートも料理も同じボタンで撮れて正しく振り分けられること
  - レシートを撮る → 「食事」タブの「在庫」に食品が冷蔵・冷凍・常温に分かれて並ぶこと
  - 家にある食品・作った料理を撮る → 使った在庫の残りが減ること。ほぼ無くなると「食べきりましたか？」が出ること
  - 同じ種類が 2 つある食材（冷凍からあげ 2 種類など）→ 食事の編集画面に「どれですか？」が出ること
  - 在庫の「食べきった」「栄養を調べ直す」、食事の編集画面の「栄養を調べ直す」
  - アプリを入れ直す → 名前の入力画面で前の名前が選ばれていること。相手の名前を選ぶと確認が出ること
  - スプレッドシートに `_foods` ができ、しばらくすると栄養が埋まっていくこと（1 日 30 品まで）
  - 料理を撮る → 「食事」タブに記録され、料理名・カロリーが出ること
  - 料理を撮ってから同じ店のレシートを撮る → 食事にレシートがひも付き、料理名がレシートの品名に寄ること
  - 二人分の料理・取り分ける料理 → 二人に割り振られること。迷う写真は「要確認」に出ること
  - 食事の編集（食べた人・割合・料理名・品の追加削除・確定・以前の内容に戻す・削除）
  - 二人の端末で同じ食事・同じ支出行を編集 → 後から保存した側に警告が出ること
  - 二人の食事の写真が相手の端末でも見られること（共有用シート `_shared_photos` が非表示でできること）
  - 代理入力の相手が、相手の端末でサインインしただけで選べること
- [ ] **v2.1.1〜v2.3.1 の実機確認**:
  - 機内モードでレシートを登録 → 通信を戻してアプリを開き直す → `_foods` の購入回数が増えること
  - 設定の「食品データの一括調査」→「調査用の文面を作る」で共有画面が出て、Gemini / Claude のアプリに送れること
  - AI の答えをコピーして「答えを貼り付けて取り込む」→ 件数が出て `_foods` に入ること（コピーでタブが残るかを特に確認）
  - チェーン店で料理を撮ってレシートも撮る → 栄養が食品データの値になる（grounding で調べ直さない）こと
  - しばらく使うと `_foods` の T 列に画像の URL が入り、在庫の一覧と「どれですか？」に画像が出ること
- [ ] **段階 1 の実機確認**: レシートを登録 → 月次シートの M 列に ID が入ること、`_items_YYYY-MM` シートが
  でき品目が並ぶこと（正規化した品名・数量・種類）、Gmail 取り込みでも同様なこと、固定費の月初コピーで
  新しい ID が振られること、編集しても M 列の ID が消えないこと
- 二人で見る写真は Google Drive ではなく、スプレッドシートの非表示シートに base64 で一時的に置く方式に決定
  （2026-10-07。仕様書 §3.5.1）。Cloud Console の設定変更・再ログインは不要

### 判断・保留中の事項

#### 要確認事項（2026-10-08 朝。仕様に不明点があり着手していないもの）
1. ~~**日本食品標準成分表の同梱**~~ → 2026-10-09 に利用条件を確認（申請不要・出典の記載のみ）し、v2.11.0 で実装（実機未確認。仕様書 §4.1）。
   量り売りの食材の調査と自炊の料理で成分表の値を使う。出典は設定画面の下。既存の `_foods` の推定値（per100g）は自動では差し替わらない
   （180 日の調べ直しの時に成分表になる）。残っている既知の弱点: 自炊の「一人前」と 1 品全体の量のあいまいさ（以前から）、包装の表示に合わせる経路の出どころ（以前から）
2. ~~**アクセシビリティ改善**~~ → 2026-10-16 夜に「文字の大きさ」に決定し、v2.17.3 で対応（実機未確認）。読み上げ・コントラストは対象外
3. ~~**Play ストア公開に向けて**~~ → 2026-10-16 夜に「公開しない（二人用の配布を続ける）」に決定。下の「Play ストア公開に向けて」は凍結
4. ~~**SuicaCSV のインポート**~~ → 2026-10-16 夜に見送りに決定
5. **GPS で店を特定**: 2026-10-16 夜に「保留を続ける」と決定（課金が要るため）

#### 将来やりたいこと（保留中）
- [ ] **GPS で食事した店舗を特定する**（2026-10-07 棚上げ）。位置から店舗名を引くには Google Places API が
  要り、課金設定が必要なため見送り。無料で使える良い方法が出てきたら実装したい。用途は「料理写真だけで
  記録したとき（レシートが無いとき）の店舗の補完」。位置履歴が共有スプレッドシートに残る点も設計時に考慮する。

#### Play ストア公開に向けて（2026-10-16 夜に「公開しない」と決定。凍結）
- [x] Gemini API キーをバンドルから外す（2026-11-05、Cloudflare Workers の中継。仕様書 §6.1）
- [ ] スプレッドシートの自動作成（初回起動時）
- [ ] ユーザーごとの API キー設定
- [ ] プライバシーポリシーページ
- [ ] SuicaCSV インポート（当初計画にあり未着手）

## 9. 運用ルール（セッション共通）

- 開発・commit・push は **`claude/reduce-google-relogin-MCMj8`** のみ。`main` は 2026-10-16 から本線と同じ位置に fast-forward で揃えている
  （`git push origin claude/reduce-google-relogin-MCMj8:main`。push すると CI が走る）。ほかのブランチへ push しない。
  クラウドセッションが自動で `ccr-…` などの別ブランチで始まったときも、作業は `reduce-google-relogin-MCMj8` に移して続ける
- **明示的に依頼されない限り Pull Request を作らない。**
- push は `git push -u origin claude/reduce-google-relogin-MCMj8`。
  ネットワークエラー時のみ 2s → 4s → 8s → 16s のバックオフで最大 4 回リトライ。
- **EAS ビルドはある程度まとめて実施する**（2026-10-17 決定。無料プランの月の回数を 10 月は 17 日で使い切った）。
  修正のたびには起動せず、実機確認したい変更がいくつかたまってから、またはユーザーの指示で 1 回だけ起動する。
  同じ日に何回も起動しない。起動したら版とビルド ID を 0 章に書く
- **APK のダウンロード URL（`expo.dev/artifacts/…`）をリポジトリに書かない**（2026-11-05。リポジトリは public で、APK から API キーなどを取り出せるため）。
  APK は expo.dev のビルドのページ（ログインが要る）から入手する。ビルドの記録は版とビルド ID だけ書く
- シークレットの値をビルドログやコミットに出さない。
- コミットメッセージは日本語、`feat:` / `ui:` / `ci:` / `docs:` プレフィックス。

### ブランチの状態（2026-10-16 夜。`git fetch --unshallow` してから比べた）
クラウドのクローンは浅い（50 件）ので、比べる前に `git fetch --unshallow origin` すること（浅いままだと無関係な履歴に見える）。
| ブランチ | 状態 |
|---|---|
| `claude/reduce-google-relogin-MCMj8` | **開発の本線**。v2.18.0 |
| `main`（GitHub の既定ブランチ） | 2026-10-16 夜に本線の最新へ fast-forward した（ユーザー判断）。push すると CI のビルドが走る（`build-apk.yml`）。今後も本線と揃えるときは fast-forward で |
| 下の 12 本 | **ユーザーが削除すると決定（2026-10-16 夜）。クラウドセッションからの削除は 403 で拒否された**ので、GitHub の Web（Branches）か Windows から削除する |

削除する 12 本:
- `backup/handoff-2026-10-11`（Windows にだけあった HANDOFF のコミット `5d6be23`。2026-10-17 に中身を本線の HANDOFF に取り込み済み）
- 本線に取り込み済み（失うものは無い）: `ccr-fee171e2-4jcph6`・`claude/competent-bose`・`claude/demo-mode-navigation-removal-8yy5bc`・`claude/elated-mendel`・
  `claude/gallant-elgamal`・`claude/intelligent-moser`・`claude/jolly-meninsky`・`claude/jovial-germain`・`claude/sleepy-antonelli`
- 別アプリ（本線に無いコミットが 1 件ずつ。削除するとコードは消える。ユーザーが削除で了承）:
  `claude/nice-bardeen`（SquatCounter `a104c1b`）・`claude/serene-moser`（カウンタ `2c23806`）
- `build-apk.yml` の push 対象から `claude/competent-bose` を外した（2026-11-03。クラウドセッションから push）

## 10. コミット履歴（直近）

`git log --oneline -20 origin/claude/reduce-google-relogin-MCMj8` で見る（ここには主な版だけ残す）。
- v2.18.0 来客と分けた品・同じレシートの撮り直し・自炊の作った量 / v2.17.6 月初の固定費の二重 / v2.17.5 写真を 2 段で読む（OCR の失敗の修正） / v2.17.4 外食の量の見積もりを食品データに残さない・eas.json / v2.17.3 端末の文字サイズへの対応 / v2.17.2 サプリの塩・自動の提案の二重 / v2.17.1 相手の記録の表示を保留 / v2.17.0 相手の記録の表示
- v2.16.0 `34fb778` 料理の写真の判別の精度上げ / v2.15.x `262cfcb`〜`cb9b103` 提案・バージョン表示 / v2.11〜2.14 `c3cdac1`〜`3fabae7`

以下は 2026-08 時点の古い履歴（参考）。

```
bc7750d fix: 代理入力の相手を当月に記録が無くても選べるようにする   ← 現在の HEAD（push 済み / v1.6.1 実機確認済み）
15e9ce0 feat: 初回起動時にユーザー名の入力を必須にする
6143504 fix: eas.jsonのコメント用キーを削除しEASビルドのスキーマ検証エラーを解消
ceb8f1f fix: モーダル内でキーボードが金額・メモ欄を隠す問題を直す
9a0679f ui: デモモードの導線を設定画面から外す（機能は残す）
6857217 fix: デモモードの1倍ジッターとDEMOバッジを直し、カテゴリ別倍率を追加
ebd337c fix: 固定費の端末間二重作成を防ぎ、ファイル入出力を共通化する
81ef59d fix: 未送信キューが後から成功した編集を上書きする問題を直す
1c26770 fix: 月シート作成時の競合を塞ぎ、OCRに中止手段を追加する
068529b feat: 一覧読み込み失敗時の再試行バナーと未送信追加行の送信待ち表示を追加
b95e2ba feat: 複数枚の読み取り結果を保存前に確認・編集できるようにする
fb69891 fix: レシート日付の取りこぼしを直しOCRの精度設定を追加
1839cdf feat: 1枚の画像に並べた複数レシートをまとめて読み取る
e8eee85 docs: リトライ・未送信キュー・ErrorBoundaryの仕組みをHANDOFFに反映
f34883a feat: 送れなかった書き込みを端末に退避して後で自動送信する
41a6f5f feat: ErrorBoundaryを追加してクラッシュ時の白画面を回避する
be03884 feat: Sheets/Gmailの429・5xx・通信断を指数バックオフで自動リトライ
24b82de docs: 恒久キーストアは見送りの決定を記録
aeb4e13 docs: PATのworkflowスコープ制約を追記
b4aa70a fix: Geminiのモデル名を固定せずListModelsから実行時に解決する
83b5f71 feat: カテゴリ選択で明細を絞り込み・デモモードでカテゴリ別合計を編集可能に
8f78d20 feat: デモモード追加・Google再ログイン対策・内部配布プロファイル
d134982 feat: カテゴリ人別表示切替・固定費月初自動作成          ← ビルド#11 成功
```

## 11. 過去にハマった点（同じ失敗を繰り返さないため）

1. **「Missing required parameter: client_id」の真因は GitHub Secrets が 1 つも未設定だったこと。**
   `.env` の YAML ヒアドキュメントのインデント問題だと推測して先に修正したが的外れだった。
   → 環境変数系の不具合は、まず**シークレットが存在するか**を確認する。
2. ビルドの進行状況を確認せずに「まだ実行中です」と報告してしまった。
   → Actions の状態は `mcp__github__actions_list` で確認してから報告する。
3. アイコン生成でモックアップの 💰 絵文字ではなくテキストの「¥」を使ってしまった。
   → デザイン指示は元のモックアップと突き合わせて確認する。
4. **「たまに日付がおかしい」の真因は、モデルの誤読よりアプリ側の厳密一致だった。**
   `YYYY-MM-DD` 以外を黙って撮影日に置き換えていたため、`2026-4-7` のようなゼロ埋め無しの
   返答が返るたびにレシートの日付が捨てられていた（2026-08-07 修正）。
   → モデルの出力形式は信用せず、**受け入れ側を寛容にしてから妥当性を検証する**。
5. **`eas.json` にコメント目的の `"//"` キーを置くとビルドが起動できない**（2026-08-14）。
   eas-cli がスキーマ検証を厳しくし `"build.preview.//" is not allowed` で弾くようになった。
   → `eas.json` に説明を書かない。意図は HANDOFF 側に残す。
6. **別セッションが同じ作業を先にやっていて push が弾かれた**（2026-10-03）。
   「デモの導線を外す」を Windows ローカルとクラウド側の両方で実装してしまい、
   `git push` が `fetch first` で拒否された。ローカル側を捨ててリモート（`DEMO_MODE_AVAILABLE`
   フラグ 1 つで戻せる作り）を採用し、重複しないコミットだけ載せ直して解決。
   → **作業開始前に `git fetch origin <ブランチ>` で差分を確認する**（セクション 7 にも記載）。
   捨てる前にバックアップブランチを切っておくと戻せる。

## 12. 過去の対応記録（完了済み）

8 章から移した完了済みの項目（2026-10-17 に移動。内容は当時のまま）。

### 優先度の高い改善
- [x] **API レートリミット対策（指数バックオフ付きリトライ）**（2026-08-02）
- [x] axios にタイムアウト設定（Sheets/Gmail ともに 30 秒）
- [x] React ErrorBoundary（クラッシュ時の白画面回避）（2026-08-02）
- [x] 書き込み失敗時のリトライキュー（2026-08-02）
- [x] 読み込み失敗時の再試行 UI（2026-08-07。Alert に加え、失敗中は赤いバナーを常時表示しタップで再試行）
- [x] 未送信の追加行を一覧に「送信待ち」として重ねて表示する（2026-08-07。`SummaryScreen.tsx` の
  `pendingAppendRows` が未送信キューの `append` 操作を現在の表示範囲・自分の行に絞って一覧の先頭に重ねる。
  サーバー側の行番号がまだ無いため編集・トグル操作は不可）
- ~~恒久 Android キーストアを Secrets に登録~~ → **見送り決定（2026-07-30）**。上記「ビルド・配布」参照

### 中期
- [x] **検索・フィルタ機能**（2026-08-08。`SummaryScreen.tsx` に店舗名・メモの検索欄を追加。
  既存のカテゴリ絞り込み（`catFilter`）と併用可能。未送信の「送信待ち」行にも適用される）
- [x] **FlatList のページネーション**（2026-08-08。`PAGE_SIZE=50` 件ずつ段階的に描画し、
  `onEndReached` に加えて 300ms 間隔のタイマーでスクロールを待たず裏で先読みする。
  範囲・絞り込み・検索・並び替えを変えると先頭からやり直す。
  合計・カテゴリ別集計は従来どおり全件を対象にする（ページングは表示のみ））
  - **フロートのスクロールボタン**（画面右上「最上部へ/↑10%」・右下「↓10%/最下部へ」）を追加。
    Android の `persistentScrollbar` は機種のテーマ次第で細く見えづらいことがあるため、
    件数が多い範囲でもスクロールバーに頼らず移動できるようにした。`scrollToOffset` は
    渡した位置にそのまま着地し後から補正されないため、10% 移動は 1 回押して 1 回だけ動く。
    「最下部へ」は未読み込み分があれば先に全件読み込んでから `scrollToEnd` する
    （`onContentSizeChange` で読み込み完了を検知してから 1 回だけジャンプ）。
    右下フロートボタンが最後の明細の「編集」ボタンと重なっていたため `contentContainerStyle`
    に `paddingBottom:100` を追加して回避（2026-08-09 修正）。また「最下部へ」の着地待ち
    （`jumpToEndPending`）は範囲・絞り込み・並び替えを変えた時点で取り消すようにした
    （そうしないと絞り込みで表示件数が減った瞬間に意図せず一番下までスクロールしうる）。
- [x] **オフライン対応**（2026-08-08。新規 `services/RowsCacheService.ts` が読み込めた一覧を
  表示範囲ごとに端末へ保存し、通信失敗時はそれを表示する。書き込み側の `WriteQueueService` と対になる
  読み取り側のオフライン対応。灰色バナーで「〜時点のデータを表示中」と案内しタップで再取得できる。
  ユーザー名・デモ設定は Sheets 呼び出しと分離し、通信不可でも端末ローカル読み出しだけは常に反映する
  （そうしないと自分の行の絞り込みキーが空のままキャッシュが空に見えてしまうため）。
  デモ中は保存・読み出しとも行わない（2026-08-09 修正。詳細は「デモモードの仕組み」参照）。
  サインアウト時に `RowsCache.clear()` する（同じ端末で別アカウントに切り替えても前アカウントの
  データが残らないように））
- [x] 初回オンボーディング画面（2026-10-03。サインイン画面を Bud-Rec の見た目に揃え、「サインイン → ユーザー名入力」の 2 画面で完結させた。機能紹介のスライド等は UI 文言を最小限にする方針のため入れていない）
- [x] アクセシビリティ改善（2026-10-16 夜。文字の大きさを対象に v2.17.3 で対応。実機未確認）

### 2026-08-09 アプリ全体レビューで修正した項目
critic エージェント3体（services層／画面層／カメラ・OCR・基盤）を並列でアプリ全体にかけ、
見つかった実害のあるバグを修正した。

- [x] `ListHeaderComponent={renderHeader}` が毎レンダー新しい関数参照になり、VirtualizedList が
  ヘッダー（検索欄含む）を丸ごと再マウントしていた。**検索欄に1文字打つたびにキーボードが
  閉じる**という致命的な不具合になっていたはず。`ListHeaderComponent={renderHeader()}` に修正。
- [x] デモ漏れ3件目・4件目（`pendingAppendRows`／`RowsCacheService` に続く同パターン）:
  `SettingsScreen.tsx` の「未送信の変更」一覧、`LastBatchService`（`CameraScreen.saveRows`）が
  マスクされない実データをそれぞれ画面表示・端末ファイルに残していた。両方ともデモ中は
  スキップするよう修正。サインアウト時に `LastBatch.clearLastBatch()` も呼ぶようにした。
- [x] `providers/geminiModels.ts` の `console.warn` が生の axios エラー（リクエストの
  `params`＝APIキーを含む）をそのまま渡しており、モデル一覧取得の失敗のたびに
  Gemini API キーがログに出る経路があった。メッセージのみ渡すよう修正。
- [x] `CameraScreen.handleProcessPending`（バナーからの一括処理）が `AuthError` 後も
  残り全件に対して処理を続け、同じ Alert を件数分積んでいた。`processReceipt` が
  「再サインインが必要な状態で終わったか」を返すようにし、ループを打ち切るようにした。
- [x] `SheetsService.flushWriteQueue` が `AuthError` も他の一時失敗と同様に握りつぶし、
  `App.tsx` の `syncPending().catch()` が実質デッドコードになっていた（本当にセッションが
  切れていても自動送信経路ではサインアウトさせられなかった）。`AuthError` は再スローし、
  `App.tsx`／`SettingsScreen.tsx` 双方で受けてサインアウト状態にするようにした。
- [x] 未送信キューの部分送信（例: 3件中2件成功）で、送れた分が `pendingAppendRows`
  （表示専用）からは消えるのに `rows` にはまだ反映されておらず、一覧から一時的に
  消えたように見えていた。件数が「0になった時」ではなく「減った時」に再読込するよう修正。
- [x] 明細編集モーダルの日時欄が無検証で任意の文字列をそのまま保存できた
  （`sheetNameFromTimestamp`／重複検出は正規表現前提のため壊れうる）。
  `ReceiptReviewModal.tsx` の `normalizeTimestampInput` を再利用して保存前に検証するよう修正。
- [x] OCR が返す `category` が候補一覧に対して検証されておらず、表記ゆれ等で孤立した
  カテゴリがそのまま書き込まれうる問題を修正（候補外なら空文字＝「未設定」扱いに寄せる。
  固定の「その他」に寄せると、それ自体が候補一覧に無い場合に同じ問題を再生産するため避けた）。
- [x] `CameraScreen.handlePickImage`（ギャラリー選択）が `busy` セットをピッカー起動前に
  行っておらず、連打で多重起動しうる非対称さがあった。撮影ボタン側と揃えた。
- [x] `SummaryScreen` の `currentRange` は `rangeOptions` 読み込み前後でオブジェクト参照が
  変わり（中身が同じでも）、起動直後に一覧取得が2回走っていた。`useEffect` の依存を
  内容ベースの `currentRangeSignature`（文字列）に変更。
- [x] `httpRetry.ts` の `retryDelayMs` が `Retry-After` ヘッダーの値を指数バックオフ用の
  `MAX_DELAY_MS=8000` で無条件にキャップしており、コメントの意図（Retry-After優先）と
  実装が食い違っていた。Retry-After 専用の上限（30秒）を別に設けた。

### 2026-08-12 追加修正（レビューで見送っていたうち、安く塞げる2件）

- [x] **新しい月シートの初回作成時、ヘッダー書き込みが直後の追記を消しうる問題**
  （`SheetsService.writeHeaderRow`）。`addSheet` してからヘッダーを A1 へ PUT するまでの間に、
  別プロセス（夫婦の別端末、または同一端末の Gmail 自動取込と固定費月初コピーの並行実行）が
  「シートはもう在る＝ヘッダーも書かれている」と判断して先に 1 行を追記すると、
  ヘッダーがまだ無いのでその追記は 1 行目に入り、後から確定するヘッダー PUT に消されていた。
  **ヘッダーを無条件 PUT せず、先に A1:L1 を読んで分岐するようにした**:
  空なら通常どおり PUT / 既にヘッダーなら何もしない / 明細行が入っていたら
  `insertDimension` で上に 1 行差し込んでからヘッダーを書く（明細を消さない）。
  追加コストは新規シート作成時の GET 1 回だけ（月 1 回）。
  - 残る穴: ヘッダー書き込み前にアプリが落ちると、1 行目が明細のままのシートが残り、
    以降 `ensureSheet` は「存在する」と判断するので誰も直さない。その行は `getRows` に
    ヘッダーとして読み飛ばされ一覧に出ない。発生条件が狭いため未対応。
- [x] **OCR に中止手段が無かった問題**（`CameraScreen` / `GeminiProvider` / `AIProvider`）。
  429 が複数モデルで連続すると最悪 7 分半ほど「OCR解析中...」のまま操作できなかった。
  `AbortSignal` を `extractReceipts` まで通し、**進捗表示の横に「中止」ボタン**を出すようにした。
  中止は失敗扱いにしない（リトライも 3 択ダイアログも出さず、画像は pending に残すので
  バナーから後で再開できる）。モデルを乗り換える手前でも毎回 abort を見るので、
  「中止したのに次のモデルを試し始める」ことはない。新しい `CancelledError` で識別する。

### 未送信キューと直接書き込みの整合（2026-08-12 実装）

キューの項目は「積んだ時点のスナップショット」を持つ。通信が戻ったあとに同じ行を編集して
**その書き込みだけ先に成功**すると、あとから流れる古いキュー項目が新しい内容を上書きしていた。
原因は順序だけでなく **書き込みの入力そのものが古いこと** でもあったので、2 か所を直した。

**1. 成功した直接書き込みに合わせてキューを畳む**（`WriteQueueService.reconcileAfterDirectWrite`）

各操作が書く列は決まっている: `updateRow`=A:L / `updateFlags`=H:J / `setRecurring`=K /
`markDeleted`=L。`writeOrQueue` が成功したら、同じ `sheetName+rowIndex` のキュー項目から
**重なる列だけ**を潰す。

- 全部の列が上書きされたキュー項目は捨てる（例: 直接 `updateRow` 成功 → 同じ行の
  `updateFlags` は不要）。
- 部分的にしか重ならないのは `updateRow` だけ（A:L をまとめて書くので列を削れない）。
  この場合は捨てずに、**重なる列の値だけ新しいものに差し替えて**送る。
  例: オフラインでメモを直して `updateRow` が退避 → 復帰後に除外をトグルして
  `updateFlags` が直接成功 → キューの `updateRow` の H:J だけ新しい値に差し替える。
  こうするとメモ（オフラインの編集）も除外（オンラインの編集）も両方残る。
- 単純に「その行のキューを全部捨てる」にしなかったのはこのため。捨てるとオフラインで
  直したメモが消える。
- **キューからの再送（`flushWriteQueue`）では呼ばないこと。** キュー内は積んだ順に送るので
  畳む必要が無く、畳むとむしろ壊れる。

**2. 「前回の登録」がシートを読み直す際に未送信の変更を重ねる**（`WriteQueueService.applyPendingTo`）

`handleOpenLastBatch` は表示中の期間と関係なくシートを読み直すため、退避中の変更が
反映されていなかった。そこから保存すると **書き込む中身が既に古い** ので、1 だけでは
上書きを防げない（キューを畳んでも、畳んだ先の値が古い）。読み込んだ行に未送信の変更を
重ねてからモーダルに渡すようにした。

- `pickBatchRows` に `overlay` 引数を足し、**シート上の値と未送信を重ねた値のどちらでも
  照合する**（返すのは重ねたほう）。キーがどちらの値で記録されているかは経路で違うため:
  一覧の編集モーダル経由の未送信はキーが古いまま、「前回の登録」経由の未送信は
  保存時に `saveLastBatch` が走るのでキーが新しくなっている。
- 一覧画面自体は楽観的更新で `rows` が既に最新なので、重ねる必要は無い。

**対象外**: 別端末（夫婦のもう一方）が同じ行を直していた場合の競合。検知には行ごとの
バージョン管理と読み込み後の書き戻しが要り、Sheets 相手では過剰と判断した。
**同一端末内の整合性に絞っている。**

### 固定費の月初コピーを端末間で二重に作らない（2026-08-12 実装）

「適用済み月」の判断を **端末ローカルからスプレッドシートの `_config` へ移した**
（`CONFIG_KEY_RECURRING_APPLIED_MONTH`）。端末ごとに持っていたときは、夫婦の 2 台が
月初にほぼ同時に起動すると両方が「まだ未適用」と判断し、同じ固定費行を 2 つ作りえた。

- **コピーする前に `_config` へ書く（先に確保する）。** 済ませてから書くと、その間に
  起動したもう一方の端末も未適用と判断してしまい、窓が「読み込み＋N 行の追記」ぶん開く。
  先に書けば窓は 1 往復ぶんに縮む。
- 途中で失敗したらフラグを消してから投げ直す。残すと今月ぶんが永久に作られなくなるため。
- 既存の重複防止キー（`store|category|user|amount`）はそのまま残してある。確保の直後に
  当月シートを読み直すので、わずかな差で先を越された場合はこちらが拾う。
- `PreferencesService` の端末ローカルのフラグは残してあるが、**役割は「起動のたびに
  通信しない」ための目印だけ**に降格した。正は `_config` 側。

**残る穴**: 確保した直後にアプリが強制終了されると、フラグだけ立って行が作られない
（あるいは途中まで）状態になり、その月は自動で作り直されない。Sheets API に CAS が無く、
これ以上は排他制御を持ち込むことになるため許容している。気づいたら手で足すこと。

### コード整理（2026-08-12）

`<documentDirectory>/*.json` の読み書きを `services/jsonFileStore.ts` に集約した
（`readJsonArray` / `writeJson` / `removeFile` / `nowLabel`）。
`WriteQueueService` / `RowsCacheService` / `LastBatchService` の 3 つが
「JSON を 1 ファイルに置き、壊れていたら諦めて空として扱う」という同じ処理を
それぞれ写経していて、片方だけ直す事故が起きやすかったため。
`ReceiptQueueService` は画像（base64）を扱う別物なので対象外。

### 次に実装すること（2026-10-08 決定。仕様書 §8.8）
1. [x] 圏外で登録したレシートの購入回数を、通信が戻ってから食品データに記録する（§8.8.4。v2.1.1、2026-10-08。実機未確認。
   確認: 機内モードでレシートを登録 → 通信を戻してアプリを開き直す → `_foods` の購入回数が増えること）
2. [x] 設定画面に「食品データの一括調査」（v2.2.0。実機未確認）。外食のメニューを店名に含まれるチェーン名で引く処理も追加
3. [x] 方式 C・チェーン店のメニュー（2026-10-08。**調査結果は作成済み、スプレッドシートへの取り込みはまだ**）。
   `C:\work\BudRec\private\food-research\`（git 管理外。リポジトリが public なので家計のデータは置かない）の README.md に
   中身と取り込み方。品目 427 件（名寄せ後 715 品目のうち外食・特定できない品目を除く）＋チェーン店 23 社 6,047 メニュー
   （2026-10-08 にユーザーが推定値も含めて取り込むと決定。PC からスプレッドシートにインポートする）
4. [x] パッケージ画像（v2.3.0。実機未確認）。空き時間に参照ページの og:image を探し、在庫の一覧と「どれですか？」に表示

### 要確認事項（2026-10-08 夜）→ 回答済み
1 は PC でインポート、2 は推定値も入れる、3 は 23 社まで調査済み（公式に表示が無い店・ケンタッキーは未収録）、
4 は別名の対応表を実装（v2.3.2）、5 は許容、6 は push 済み（`4b6406d`）・EAS ビルド `4db88795` を起動（完了は Discord 通知と
`kakeibo/.build-status.txt`）。以下は当時の内容。
1. **食品データの取り込み方**: PC で `private/food-research/foods_sheet.tsv` をスプレッドシートにインポート（1 回で済む。おすすめ）か、
   スマホのアプリから 100 行ずつ 38 回貼るか。手順は README.md。Claude Code から Google ドライブに書き込む手段は
   スプレッドシートのタブ単位の書き込みができないので、作業はしていない
2. **推定値の扱い**: 品目 427 件のうち公式の表示は 44 件だけで、残りは一般的な値での推定（コンビニの総菜・パンは粗い）。
   推定値も取り込むか、公式の 44 件だけにするか（推定だけ外すなら `items_*.tsv` の official=FALSE 行を消す）
3. **未収録のチェーン店**: 丸亀製麺・築地銀だこは公式に栄養表示が無い（アレルゲンのみ）。しゃぶ葉・洋麺屋五右衛門・回転寿司みさき・
   KFC・やよい軒など来店 1〜2 回の店は調べていない。必要なら追加で調べる
4. **店名の表記ゆれ**: レシートの店名が「MOS BURGER」「KFC」のような英字だと、チェーン名「モスバーガー」に当たらない
   （`FoodService.findMenu` は店名にチェーン名が含まれるかで判断）。別名の対応表を足すかどうか
5. **品名の照合**: 過去の品目は Claude Code が名寄せした名前で入る。今後のレシートは Gemini が正規化した名前で引くので、
   表記が違うと別の品目として新しく調べ直しになる（害は無いが栄養が二重に調べられる）
6. push と EAS ビルド（v2.3.1）はしていない
