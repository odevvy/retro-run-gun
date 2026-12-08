# retro-run-gun

Phaser 3.90, TypeScript, and Vite. The view is 384×216 with arcade physics. Placeholder art is drawn in code. No copied names or assets.

## Scripts

- `npm run dev` — Vite at http://127.0.0.1:5173
- `npm run build` — `tsc --noEmit && vite build`
- `npm run preview` — serve `dist/`
- `npm run proof` — headless screenshots (see Proof)

## Layout

- `index.html` — page shell and pixelated canvas
- `src/main.ts` — Phaser game config and scale
- `src/constants.ts` — movement, gun, soldiers, camera, score
- `src/pixelText.ts` — 3×5 glyphs for the HUD and cards
- `src/proofHook.ts` — `?proof=1` teleport API, absent in normal play
- `src/scenes/PlayScene.ts` — run, pistol, soldiers, pits, and the gate
- `src/levels/types.ts` — built-level shapes
- `src/levels/buildLevel.ts` — tile rows to solids, spawns, pits, and the exit
- `src/levels/level1.ts` — level 1, nine screens
- `scripts/proof.mjs` — Playwright proof runner
- `vite.config.ts` — `base: './'`, dev host `127.0.0.1:5173`
- `tsconfig.json` — strict, no unused locals

## Levels

`level1.ts` is screens of 24 columns. Each screen body is 10 rows; six sky rows are added above. Tiles are 16px. `.` empty, `#` solid, `=` one-way plank, `P` player start, `S` runner, `G` soldier who stays put, `E` exit. Markers sit in the air cell above the surface. `buildLevel` checks the grid and returns bodies. Another level is another screen list passed to `buildLevel`. `PlayScene` currently loads `level1Rows()`.

## Constants

- View `384×216`. Run `200`. Jump velocity `-360`. Gravity `1300`. Early-release jump cut `0.45`.
- Pistol: magazine `7`, cooldown `300` ms (about 3.3 shots/s), reload `1000` ms, bullet speed `420`.
- Player hearts `3`. Soldier hits `2`. Soldier speed `80`. Kill score `100`.

## Controls

Left/Right or A/D run. Space, W, or Up jumps; release early for a shorter hop. J or X shoots one round. R reloads. A pit costs a heart and returns you to the last solid ground. The gate shows `LEVEL CLEAR` with the score. R or Enter plays again after game over or clear.

## Conventions

English names and comments. Strict TypeScript. Textures are generated in code. One small playable step per PR. Squash-merge into `main` after `npm run build` and `npm run proof` pass, then delete the branch. Record a short video only when the step is about feel.

## Proof

`npm run proof` serves the preview build, opens `/?proof=1`, runs right, jumps, and shoots, then teleports to the first pit, the trench, and the gate. It writes four PNGs to `proof/` (gitignored) or `$PROOF_DIR`, and exits non-zero on a page error. With `?proof=1`, `window.__proof.teleportTo(x)` stands on the ground at that x, and `window.__proof.toExit()` stands on the gate. It uses system Chrome when Playwright can launch it, otherwise Playwright's Chromium (`npx playwright install chromium`).
