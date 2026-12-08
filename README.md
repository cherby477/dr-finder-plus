# DR finder Plus

A DR search tool for Rubik's Cube FMC (fewest moves). It finds DRs (domino reductions) for a scramble, reads each one as a step-by-step solution (EO → RZP → DR and other routes), and finishes it.

Open it in the browser: https://cherby477.github.io/dr-finder-plus/

Everything runs in your browser. Nothing you enter is sent anywhere, and the settings are kept only in your browser.

## How to use

1. Paste a scramble and press Search (or Enter). Random puts in a random-state scramble in the WCA FMC form (R' U' F … R' U' F).
2. Best solutions shows the shortest full solutions for each route, written as a reconstruction:

```
(L2 D') // EO 2
(F) // DR-4c6e 3
B2 U2 L B2 D2 B D2 F // 2c3,2e 11
L U2 F2 L' B2 D2 L // HTR 18
U2 R2 B2 // finish 21
```

3. All results lists every state found. Click a row to compute the optimal finish from it. You can sort the list (moves, axis, side, HTR subset) and filter it by moves, by move count, by HTR subset (with or without the bad-edge count), by the kind of EO it starts from, and by RZP. Copy CSV / Download CSV export the rows shown.
4. Copy recon copies the step lines; Copy solution copies the one-line solution.

## Routes

The left panel has one tab for each DR family. Each family can be reached from several kinds of EO, each with its own settings.

- DR: from EO, wrong-axis EO or EOM (EO-free triggers), through an RZP and a trigger.
- DR-Xs (DR-1s / 2s / 3s): from a slice EO through RZP-Xs, or read as CO first (CO → insert → DR-Xs). Then a slice fix into a real DR.
- pseudo DR: from EO or EO-0s8d, through an RZP.
- DR-0cXe: from EO or Shiftable EO, through an RZP, then into a DR.

The finish after the DR is the optimal one within the settings. The settings include the quarter-turn limits per HTR subset, and optional DR-breaking finishes (HTR-1s, 4a1,4e, HTR-2s). A DR-breaking finish is used only when it is shorter; when the same moves read as an ordinary HTR and finish on one side, they are written that way.

The RZP details can cut the NISS switch by ARM + pairs (sub-7 rate, the table from blog.uesyuu.com, or your own rule).

The gear button opens Settings: other names (DR-Xs / DR-fe, pseudo DR / DR-RLUD / DR-2s 8fe, Slice EO, misoriented Slice EO), how the recon is written, the display, and the search (one more move on every step limit, EO-free past the DR limit, rows finished per family).

## Labels

- `DR-4c6e`: an RZP state, written as its bad corners and bad edges (4c, 6e).
- `2c3,2e`: the HTR subset of the DR's corners, then its bad edges.
- `4a1:3α,4h:3β` (All results, under the type): the corner and edge FR subsets of the DR, as in the FR subsets articles (6e / 8e with 0c or 2c corners are left as the bad-edge count).
- `DR-1s (2c5, UD-color, FB-face)`: a DR-Xs. 1s is the number of slices to fix. color is the axis of the colour the corners are oriented to, and face is the axis of the faces it points to.
- `EO-2s2d`: an EOM (EO-free trigger route), written as EO-XsYd: X flipped slice edges, Y flipped DR-layer edges.
- `( )`: moves on the inverse side (NISS).

The (?) buttons next to some settings explain them in more detail.

## Notes

- The DR search goes up to 11 moves as a full search. 12 moves (the default 4a1,4e limit) are searched from short EOs (EO and wrong-axis EO); EO-free readings past the DR limit are searched only with Settings → Search → EO-free past the DR limit.
- The pseudo DR finish is the best one among a fixed number of candidates, so it is not always optimal (but the same on every device).
- A search with long limits can take tens of seconds. You can stop it at any time; the results found so far stay.

## Source and build

The source is `src/DRfinderPlus.jsx` (one React component; the search engine runs in a Web Worker made from the same file). `app.js` is built from it:

```
npm install
npm run build
```

Only whitespace is minified: the Worker is made from the source text of some functions, so their names must stay as they are.

## License

MIT. See [LICENSE](LICENSE).
