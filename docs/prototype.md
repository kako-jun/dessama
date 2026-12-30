# でっさまの夜｜本編の雛形

『せおはやみ』と同じ構成を使う。Web は Astro のトップページと本編入口、章ページを持ち、描画・文字送り・選択肢・終劇は既存の name-name プレイヤーに任せる。縦長ノベル表示は `content/scripts/ja/script.md`、仮脚本は `content/scripts/ja/main/`。背景と人影は差し替え用の素材で、実写の桔梗庵や確定シナリオではない。

## トップページ

雪の夜の曇り空の下、海に立つ一本の街灯とその緑の光の反射を、SFC を意識したドット絵で描く。題字は『かまいたちの夜』へのオマージュの隷書体で、マゼンタの文字に白縁と筆のかすれを残し、末尾の大きな「夜」の下端から滴が垂れる。人物と人影は本編の素材とし、トップページには置かない。スクロールまたは「本編を読む」のリンクから章一覧へ移動する。英語版の題字素材 `assets/images/landing/title-en.svg` はまだドット絵にしていない（仮題: The Night of Dessama）。

### ドット絵の格子

背景・反射・題字・雪はすべて横 256 ドット（縦 455）の同じ論理格子に置き、拡大は最近傍（`image-rendering: pixelated`、整数座標）で、補間や半透明は使わない。重ね順は背景→海→灯→題字→雪。スクロール時の題字も 1 ドット単位で動く。

ゲーム画面は本編のプレイヤーと同じく縦長。横長の画面では中央に 9:16 の枠を出して 256x455 の格子全体を収め、左右は黒の余白にする。9:16 より細長い画面は全面に敷き、左右を切る。

置き方は `src/lib/stage.mjs` が決める。最初に見える高さ（svh）から「本編を読む」の分を除いた中に題字が収まらない時は、枠を縮めて黒の余白で中央に寄せる（9:16 の枠でも同じ）。入口が題字の横にある横向きの画面では場所を空けない。細長い画面では題字の全体と灯が「本編を読む」より上に残る倍率を選び、可能なら 1 ドットを端末の画素の整数倍にする。9:16 の枠では高さに合わせて拡大するため、ドットの幅が 1 画素ずれることがある。横向きの低い画面では入口を右の余白に寄せる。

### 海・灯・反射

`src/lib/sea.mjs` が 12 コマ/秒で描く。海は行ごとの横ずれと縦ずれ、波頭の色の段差でゆらゆら揺らす。ずれは整数ドットで、色は原画の色から選ぶ。空、雪をかぶった岩、灯柱、浮きは `title-sea-mask.png` で止める（多角形は生成スクリプトの `STILL`）。波頭の段差は反射の明るい緑までは上げない。

灯の球とにじみ、海に映った光は同じ明るさに連動する。周期の違う揺れを重ねた 24 段階で、色は原画の緑の並びの中間も使う。

### 雪

`src/lib/snow.mjs` が canvas に描く。静か→突風→凪→猛吹雪→静か を繰り返し、各区間の長さと風の強さは毎周変わる。手前の大粒は 3 階調の雪片（7〜18 ドット）。約 30fps で、タブが隠れた時と表紙が画面外の時は止める。`prefers-reduced-motion` では雪は静止画になり、海・灯・反射も動かない。

### 素材

背景 `title-bg.png` と題字 `title-logo.png`（いずれも 256x455、`assets/images/landing/`）が原画。海のマスク `title-sea-mask.png` と大粒の雪片 `title-flakes.png` は生成物で、`uv run scripts/build-title-assets.py` が背景と `scripts/title-flakes-atlas.webp`（6x6 の雪片アトラス、384px）から作る。

題字の横書き版 `title-logo-yoko.png`（476x95、透過）は生成物で、`uv run scripts/build-title-logo-yoko.py` が `title-logo.png` の字をドットのまま切り出して横に並べて作る。横に長い場所で題字を見せるときに使う。トップページは縦書きのまま。

## フッター

章一覧と各章ページの末尾に `src/components/SiteFooter.astro` の奥付を置く。作品名の右にビルド日時の日本時間の日付を `vYYYY-MM-DD` で表示する。`npm run build` が `PUBLIC_BUILD_DATE` を設定し、開発時は `vdev` と表示する。QR コードは 120px 四方の予定地として用意し、素材が完成したら画像と差し替える。作者のサイト（llll-ll.com）と著作権表記、Nostalgic の訪問数（ID `dessama-9074e5e0`、`type="total"`、`format="text"`）をその下に並べる。

## 本番の接続

1. このリポジトリの差分を反映する。
2. name-name の `worker/src/projects.ts` に `name: "dessama"`、`repo: "kako-jun/dessama"`、`scriptsDirs: { ja: "content/scripts/ja" }`、`fallbackLang: "ja"`、`unlisted: true` を指定して Worker をデプロイする。`unlisted: true` により未ログインのプロジェクト一覧には表示されず、URL から直接プレイできる。登録用の差分は別ファイル。フロントエンドのコード変更は不要。
3. Web をビルド・配信する。開発用の公開先は `https://dessama.llll-ll.com/`、プレイヤーは既定で `https://name-name.llll-ll.com/play/dessama?scene=…`。章を個別再生できることと、第2章への直リンクが読了まで閉じることを確認する。試作期間中のページには `noindex` を設定し、URL を共有しない運用とする。

章の開始前は「読む」「全画面で読む」を縦に同じ高さで並べ、どちらでも埋め込みプレイヤーを開始する。全画面化できない環境では通常表示で続けられる。再生中は枠の右上にマゼンタの三角ボタンを薄く常駐させ、全画面表示への切り替え・解除に使う。せおはやみと同じ方式で標準と WebKit の Fullscreen API を選び、全画面状態の変化に三角の向き（通常は右上、全画面中は左下）を同期する。操作時は2.8秒間濃く表示する。章一覧の「読了」もマゼンタで示す。ゲーム内のシークバー、設定スライダー、オートボタンの有効時の色は `content/scripts/ja/script.md` の `seekbar_color: "#ef40ad"` で揃える。

終劇時には name-name が `{source:"name-name", type:"story-ended", scene, project}` を親に通知する。親は送信元オリジンと iframe、作品名とシーンIDを照合し、`localStorage["dessama"]` に読了を記録する。全画面中なら、せおはやみと同じように Fullscreen API で全画面表示を解除して埋め込み表示へ戻す。章の読了が次の章の表示・再生条件になる。保存できないときは次章を開かず、サイトデータの保存を許可してから「保存を再試行」で同じ読了を記録できる。これは端末ごとの進捗であって、公開ファイルのアクセス制御ではない。

## 開発環境で、本物の name-name を起動する

Node.js 22.23.4 以降と name-name のチェックアウトが必要。作品データだけを返す読み取り専用のローカル API を用意した。CORS は `http://127.0.0.1:7374` と `http://localhost:7374` を許可する。

```sh
# dessama: 端末1
node scripts/local-content-api.mjs

# name-name/frontend: 端末2
npm ci
VITE_API_URL=http://127.0.0.1:7375 npm run dev -- --no-open --host 127.0.0.1

# dessama: 端末3
npm ci
PUBLIC_DESSAMA_PLAYER=http://127.0.0.1:7374/play/dessama npm run dev
npm test
```

`http://127.0.0.1:7374/` を開き、name-name の API URL が `http://127.0.0.1:7375` になっていることを確認する。以前の API URL がブラウザーに保存されている場合は画面で変更する。保存済みの URL は環境変数より優先される。

トップページから本編の序章を開き、name-name の画面で最後の文章まで読み進める。埋め込み再生では章外の行き先となる「読み終える」選択肢が省略され、その場で自動的に終劇する。Web 側の「次の章へ」が出現し、再読み込みしても第一章を開ける。

参照: [せおはやみの Web 連携仕様](https://github.com/kako-jun/theo-hayami/blob/9e8641262bafb07c071710d95f83e3f3bb8ca1ec/docs/09_production/site_structure.md)
