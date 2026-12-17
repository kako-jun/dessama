# でっさまの夜｜本編の雛形

『せおはやみ』と同じ構成を使う。Web は Astro のトップページと本編入口、章ページを持ち、描画・文字送り・選択肢・終劇は既存の name-name プレイヤーに任せる。縦長ノベル表示は `content/scripts/script.md`、仮脚本は `content/scripts/main/`。背景と人影は差し替え用の素材で、実写の桔梗庵や確定シナリオではない。

## トップページ

夜の雪の海を描いた背景素材 `assets/images/landing/night-sea.webp` と、透過 SVG の縦書きの題字 `assets/images/landing/title-ja.svg` を重ねる。『かまいたちの夜』へのオマージュとして、傾きと大小の異なる文字を右寄りの列に置き、末尾の大きな「夜」を左へずらす。筆の揺らぎと淡い縁取りを加え、題字と滴をマゼンタで描く。英語版の題字素材 `assets/images/landing/title-en.svg` も同じ色と縁取りで用意する（仮題: The Night of Dessama）。スクロールに応じて海の背景がゆっくり近づくパララックス演出を使う。人物と人影は本編の素材とし、トップページには置かない。スクロールまたは「本編を読む」のリンクから章一覧へ移動する。

## 本番の接続

1. このリポジトリの差分を反映する。
2. name-name の `worker/src/projects.ts` に `name: "dessama"`、`repo: "kako-jun/dessama"`、`scriptsDir: "content/scripts"`、`unlisted: true` を指定して Worker をデプロイする。`unlisted: true` により未ログインのプロジェクト一覧には表示されず、URL から直接プレイできる。登録用の差分は別ファイル。フロントエンドのコード変更は不要。
3. Web をビルド・配信する。開発用の公開先は `https://dessama.llll-ll.com/`、プレイヤーは既定で `https://name-name.llll-ll.com/play/dessama?scene=…`。章を個別再生できることと、第2章への直リンクが読了まで閉じることを確認する。試作期間中のページには `noindex` を設定し、URL を共有しない運用とする。

終劇時には name-name が `{source:"name-name", type:"story-ended", scene, project}` を親に通知する。親は送信元オリジンと iframe、作品名とシーンIDを照合し、`localStorage["dessama"]` に読了を記録する。章の読了が次の章の表示・再生条件になる。保存できないときは次章を開かず、サイトデータの保存を許可してから「保存を再試行」で同じ読了を記録できる。これは端末ごとの進捗であって、公開ファイルのアクセス制御ではない。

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
