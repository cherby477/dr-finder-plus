# DR finder Plus

A DR search tool for Rubik's Cube FMC (fewest moves). It finds DRs (domino reductions) for a scramble, reads each one as a step-by-step solution (EO → RZP → DR and other routes), and finishes it.

Open it in the browser: https://haru-cube.github.io/dr-finder-plus/

Everything runs in your browser. Nothing you enter is sent anywhere, and the settings are kept only in your browser.

## How to use

1. Paste a scramble and press Search (or Enter). Changing the scramble clears all results (a search still running stops); spaces alone do not count. Random scramble, under the box, puts in a random-state scramble in the WCA FMC form (R' U' F … R' U' F). Past scrambles, next to it, lists every scramble you have searched (newest first, kept in this browser); pick one to put it back in the box.
2. Best solutions shows the shortest full solutions for each route, written as a reconstruction. Each way into a family has its own section (DR: EDH / AR / wrong-axis DR / EO-free; DR-Xs / CO first; pseudo DR / EO-0s8d; DR-0cXe / Shiftable EO):

```
(L2 D') // EO 2
(F) // DR-4c6e 3
B2 U2 L B2 D2 B D2 F // 2c3,2e 11
L U2 F2 L' B2 D2 L // HTR 18
U2 R2 B2 // finish 21
```

3. All results lists every state found. Click a row to compute the optimal finish from it. The move search shows the rows that contain the moves in a row exactly as typed (R U F does not match R U F'): without ( ) on either side, in ( ) on the inverse side only. You can sort the list (moves, axis, side, HTR subset) and filter it by moves, by move count, by HTR subset (with or without the bad-edge count), by the kind of EO it starts from, and by RZP. Copy CSV / Download CSV export the rows shown.
4. Copy recon copies the step lines; Copy solution copies the one-line solution.

## Routes

The left panel has one tab for each DR family. Each family can be reached from several kinds of EO, each with its own settings.

- DR: from EO, wrong-axis EO or EOM (EO-free triggers), through an RZP and a trigger; or EO → AR → DR (the AR, also called JZP, is reached by the last quarter turn on the DR axis, and the DR from it with quarter turns on the third axis and half turns only; the name AR / JZP is chosen in Settings > Names).
- DR-Xs (DR-1s / 2s / 3s): from a slice EO through RZP-Xs, or read as CO first (CO → insert → DR-Xs). Then a slice fix into a real DR.
- pseudo DR: from EO or EO-0s8d, through an RZP.
- DR-0cXe: from EO or Shiftable EO, through an RZP, then into a DR.

The finish after the DR is the optimal one within the settings. The settings include the quarter-turn limits per HTR subset, and optional DR-breaking finishes (HTR-1s, 4a1,4e, HTR-2s). A DR-breaking finish is used only when it is shorter; when the same moves read as an ordinary HTR and finish on one side, they are written that way.

Every RZP stage can be switched off (the EO, wrong-axis, RZP-Xs, pseudo DR and DR-0cXe ones): the route is then read without it, for example wrong-axis EO → DR or Slice EO → DR-Xs, the first step ending at its last quarter turn.

Each RZP has a NISS row (next to Triggers) that opens its NISS settings: before step (the RZP starts on the other side from the EO), during step (the RZP itself uses both sides), and for DR the switch by ARM + pairs (sub-7 rate, the table from blog.uesyuu.com, or your own rule: drag each ARM to the fewest pairs it switches at, or to "never"). Before step can be decided by the EO: only after an EO of at most N moves, or only while the scramble has fewer than N EOs within the EO settings (the box shows the count for the scramble you typed; for Shiftable EO and EO-0s8d it counts those steps).

pseudo DR and DR-0cXe use the DR tab's EO settings unless their "Same as DR" is turned off.

The gear button opens Settings: other names (DR-Xs / DR-fe, pseudo DR / DR-RLUD / DR-2s 8fe, Slice EO, misoriented Slice EO), how the recon is written (by default as in FMC League comments on 333.fm: `U (B' R U') // EO (4/4)`, `B' (D2 L D2 B2 L' F) // DR 4b2 2e (7/11)`, `... // HTR (7/18)`, `... // finish (4/22)`; commas or spaces between the parts, the DR line as `DR 4b2 2e` / DR / HTR subset / both with or without the axis and edges, the RZP in the DR line or on its own line as DR-4c4e / RZP / RZP 4c4e, finish or solved, the axis of each kind of EO line on its own (EO, wrong-axis EO, EO-0s8d, Slice EO, Shiftable EO, EOM: off / UD / UD-axis / (UD)), lower-case labels, cancellations as 8-1, a space after the mark or not, DR-Xs as `DR-1s, 4b2` or `4b2-1s`, Slice EO with or without its EO-XsYd), the display (including a net of the scrambled cube and the colour of each face, whether Best solutions shows the other solutions of the same and one more move, and two columns of Best solutions on a wide screen), and the search (one more move on every step limit).

## Labels

- `DR-4c6e`: an RZP state, written as its bad corners and bad edges (4c, 6e).
- `2c3,2e`: the HTR subset of the DR's corners, then its bad edges.
- `4a1:3α,4h:3β` (All results, under the type): the corner and edge FR subsets of the DR, as in the FR subsets articles (6e / 8e with 0c or 2c corners are left as the bad-edge count).
- `DR-1s, 2c5, UD-color, FB-face`: a DR-Xs. 1s is the number of slices to fix. color is the axis of the colour the corners are oriented to, and face is the axis of the faces it points to.
- `EO-2s2d`: an EOM (EO-free trigger route), written as EO-XsYd: X flipped slice edges, Y flipped DR-layer edges.
- `( )`: moves on the inverse side (NISS).

The (?) buttons next to some settings explain them in more detail.

## Notes

- Everything inside the settings is searched; nothing is cut by time or by a number of rows. Past the DR limit (the default 4a1,4e limit of 12), the DR is searched from the EO, wrong-axis EO and EOM starts.
- The pseudo DR finish turns the pseudo DR into a DR with up to 4 layer moves, then finishes optimally.
- DR is searched first; the other families start when it is done. They run in Web Workers, one per family lane (DR-Xs, pseudo DR, DR-0cXe) when the device has the cores for it, so those lanes run side by side.
- Changing how the results are read or finished (RZP, NISS, triggers, Slice EO and so on) finishes them again by itself, without a new search. What is already worked out is reused: a narrower setting mostly needs nothing new (only rows that can now be the best are finished), and going back to a setting used since the search takes its results as they were. Only a wider search range asks to search again. The question can be turned off in Settings > Search (Ask to search again); the gear in the question opens that setting. With it off, the results stay and are marked "Settings changed since the search."
- A search with long limits can take tens of seconds. You can stop it at any time; the results found so far stay.

## Source and build

The source is `src/DRfinderPlus.jsx` (one React component; the search engine runs in a Web Worker made from the same file). `app.js` is built from it:

```
npm install
npm run build
```

Only whitespace is minified: the Worker is made from the source text of some functions, so their names must stay as they are.

## Editing

The owner and an invited collaborator edit `src/DRfinderPlus.jsx`; on every push to `main`, GitHub Actions builds `app.js` and publishes the site. See [CONTRIBUTING.md](CONTRIBUTING.md) (English and Japanese).

## License

MIT. See [LICENSE](LICENSE).
