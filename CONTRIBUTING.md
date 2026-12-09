# Editing DR finder Plus / 編集のしかた

This is for the owner and the collaborator invited to edit this repository.
このリポジトリの持ち主と、招待された共同編集者向けの説明です。

## English

Everything is in `src/DRfinderPlus.jsx`. You only need to change that file: on every push to `main`, GitHub Actions builds `app.js` and publishes the site.

1. Edit `src/DRfinderPlus.jsx` (on GitHub with the pencil button, or on your computer).
2. Commit it to `main`, or to a branch and open a pull request into `main`. A pull request is built to check it but not published; merging it publishes the site.

To try a change on your computer:

```
npm install
npm run build
```

then open `index.html` in a browser.

Notes:

- The search engine runs in a Web Worker made from the source text of some functions (`__drEngine`, `__coLib`, `__drJob`, `__drWorkerMain`). Keep each of them self-contained: they cannot use names from outside themselves.
- `app.js` in the repository is not used by the site once Pages is published by GitHub Actions; there is no need to commit it.

## 日本語

中身はすべて `src/DRfinderPlus.jsx` にあります。直すのはこのファイルだけで大丈夫です。`main` に変更が入るたびに、GitHub Actions が `app.js` を作ってサイトを公開します。

1. `src/DRfinderPlus.jsx` を直します（GitHub 上なら鉛筆のボタン、または自分のパソコンで）。
2. `main` にコミットします。または、ブランチにコミットして `main` への Pull request を作ります。Pull request はビルドが通るかだけ確かめ、公開はしません。マージすると公開されます。

自分のパソコンで試すときは `npm install` と `npm run build` のあと、`index.html` をブラウザで開きます。

注意:

- 探索のエンジンは、いくつかの関数（`__drEngine`、`__coLib`、`__drJob`、`__drWorkerMain`）のソースの文字列から Web Worker を作って動かしています。これらの関数の中から、外の名前を使わないでください。
- GitHub Actions で公開するようにした後は、リポジトリの `app.js` はサイトに使われません。コミットしなくて大丈夫です。
