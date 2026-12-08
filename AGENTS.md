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
- `src/constants.ts` — movement, soldiers, camera, score
- `src/weapons.ts` — pistol, AK47, and minigun stats in one table
- `src/upgrades.ts` — per-gun upgrade levels and effective stats
- `src/pixelText.ts` — 3×5 glyphs for the HUD and cards
- `src/proofHook.ts` — `?proof=1` teleport API, absent in normal play
- `src/scenes/PlayScene.ts` — run, guns, soldiers, pits, and the gate
- `src/levels/types.ts` — built-level shapes
- `src/levels/buildLevel.ts` — tile rows to solids, spawns, pits, and the exit
- `src/levels/level1.ts` — level 1, nine screens
- `scripts/proof.mjs` — Playwright proof runner
- `vite.config.ts` — `base: './'`, dev host `127.0.0.1:5173`
- `tsconfig.json` — strict, no unused locals

## Levels

`level1.ts` is screens of 24 columns. Each screen body is 10 rows; six sky rows are added above. Tiles are 16px. `.` empty, `#` solid, `=` one-way plank, `P` start, `S` runner, `G` soldier who stays put, `A` AK47, `M` minigun, `E` exit. Soldier markers sit above the surface. Weapon markers are the floating icon. `buildLevel` checks the grid. Another level is another screen list passed to `buildLevel`. `PlayScene` loads `level1Rows()`.

## Constants

- View `384×216`. Run `200`. Jump velocity `-360`. Gravity `1300`. Early-release jump cut `0.45`.
- Guns live in `src/weapons.ts`. Pistol: mag `7`, cooldown `300` ms, reload `1000` ms, infinite reserve, no spread. AK47: full auto `100` ms, mag `30`, reload `1500` ms, reserve `120`, spread `2` px. Minigun: spin `400` ms, then `50` ms, belt `300`, run scale `0.75` while firing.
- Player hearts `3`. Soldier hits `2`. Soldier speed `80`. Kill score `100`. Each bullet is one hit. Bullets stop on solid terrain with a short puff; one-way planks are ignored. Coin value `8`, life `6` s, magnet range `56` px.

## Controls

Left/Right or A/D run. Space, W, or Up jumps; release early for a shorter hop. J or X fires (tap for the pistol, hold for the AK47 and the minigun). R reloads. Q cycles owned guns. 1, 2, and 3 select them. Tab or U opens the upgrade shop (pauses the run); Esc, Tab, or U closes it. In the shop, W/S or arrows move, J or Enter buys. Money shows as `$N` on the HUD and resets on restart. A pit costs a heart and returns you to the last solid ground. The gate shows `LEVEL CLEAR` with the score. R or Enter plays again after game over or clear.

## Conventions

English names and comments. Strict TypeScript. Textures are generated in code. One small playable step per PR. Squash-merge into `main` after `npm run build` and `npm run proof` pass, then delete the branch. Record a short video only when the step is about feel.

## Proof

`npm run proof` serves the preview build, opens `/?proof=1`, runs right, jumps, and shoots, captures a bullet hitting a wall, then teleports to the pit, the trench, coin and upgrade UI shots, the AK47, the minigun, and the gate. It writes PNGs to `proof/` (gitignored) or `$PROOF_DIR`, and exits non-zero on a page error. `window.__proof.teleportTo(x)` stands on the ground at that x. `window.__proof.toExit()` stands on the gate. `addMoney`, `toggleMenu`, and `dropCoins` support money and shop screenshots. System Chrome is used when Playwright can launch it, otherwise Playwright's Chromium (`npx playwright install chromium`).
