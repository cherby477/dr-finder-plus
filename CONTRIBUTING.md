# Editing DR finder Plus / 編集のしかた

## English

Everything is in `src/DRfinderPlus.jsx`. You only need to change that file: on every push to `main`, GitHub Actions builds `app.js` and publishes the site.

Without write access:

1. Fork this repository (the Fork button at the top right).
2. Edit `src/DRfinderPlus.jsx` in your fork (on GitHub, the pencil button; or on your computer).
3. Open a pull request. The workflow builds it to check it; the owner reviews and merges it.

With write access (a collaborator): edit on a branch and open a pull request, or push to `main`.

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

書き込みの権限がない場合:

1. このリポジトリをフォークします（右上の Fork）。
2. フォークした側で `src/DRfinderPlus.jsx` を直します（GitHub 上なら鉛筆のボタン、または自分のパソコンで）。
3. Pull request を送ります。ビルドが通るかは自動で確かめられ、持ち主が確認してマージします。

共同編集者（書き込みの権限がある人）は、ブランチで直して Pull request を送るか、`main` に直接 push します。

自分のパソコンで試すときは `npm install` と `npm run build` のあと、`index.html` をブラウザで開きます。

注意:

- 探索のエンジンは、いくつかの関数（`__drEngine`、`__coLib`、`__drJob`、`__drWorkerMain`）のソースの文字列から Web Worker を作って動かしています。これらの関数の中から、外の名前を使わないでください。
- GitHub Actions で公開するようにした後は、リポジトリの `app.js` はサイトに使われません。コミットしなくて大丈夫です。
