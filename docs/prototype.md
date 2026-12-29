# でっさまの夜｜本編の雛形

『せおはやみ』と同じ構成を使う。Web は Astro のトップページと本編入口、章ページを持ち、描画・文字送り・選択肢・終劇は既存の name-name プレイヤーに任せる。縦長ノベル表示は `content/scripts/ja/script.md`、仮脚本は `content/scripts/ja/main/`。背景と人影は差し替え用の素材で、実写の桔梗庵や確定シナリオではない。

## トップページ

雪の夜の曇り空の下、海に立つ一本の街灯とその緑の光の反射を描いた縦長の背景素材 `assets/images/landing/night-sea.webp`（941×1672）と、透過 WebP の縦書きの題字 `assets/images/landing/title-ja.webp`（498×1220、表示高さの上限の2倍）を重ねる。題字は『かまいたちの夜』へのオマージュの隷書体で、マゼンタの文字に細い白縁を付け、末尾の大きな「夜」の下端から滴が垂れる。右寄りに置く。縁は画像に含まれるため、CSS の装飾は薄い影一つにとどめる。英語版の題字素材 `assets/images/landing/title-en.svg` はマゼンタと淡い縁取りで用意する（仮題: The Night of Dessama）。背景は画面を覆うように切り抜き、横長の画面でも街灯が見えるように上寄り（`object-position: 50% 22%`）に合わせる。街灯は右寄りの題字の左側に立つ。スクロールに応じて海の背景がゆっくり近づくパララックス演出を使う。人物と人影は本編の素材とし、トップページには置かない。スクロールまたは「本編を読む」のリンクから章一覧へ移動する。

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
