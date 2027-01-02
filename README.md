# sami.codes

Hi, I'm Sami. This is the source code for my personal website — [sami.codes](https://sami.codes).

## Games

`/games/` has 20 games with 99 levels each. They share `src/games/lib.ts` and `src/games/shell.ts`, and each game is one file in `src/games/play/`.

- `npm run check:games` plays every level with a bot and fails if one can't be won. Add a name to check one game: `npm run check:games -- snake`.
- `node scripts/games/make-levels.ts pour` makes a new set of levels for a puzzle game. This changes levels people may have already played.
- The build writes `/games/sw.js`, which saves the games on the device so they work without internet.
