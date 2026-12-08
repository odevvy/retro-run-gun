# retro-run-gun

Phaser 3.90, TypeScript, and Vite. The view is 384×216 with arcade physics. Placeholder art is drawn in code. No copied names or assets.

## Scripts

- `npm run dev` — Vite at http://127.0.0.1:5173
- `npm run build` — `tsc --noEmit && vite build`
- `npm run preview` — serve `dist/`
- `npm run proof` — headless screenshots (see Proof)
- `npm run feel-video` — short webm under `proof/` (feel checks)

## Layout

- `index.html` — page shell and pixelated canvas
- `src/main.ts` — Phaser game config and scale
- `src/constants.ts` — movement, camera, score, boss coin bursts
- `src/tuning.ts` — hearts, soldier speed, flyer speed
- `src/weapons.ts` — pistol, AK47, and minigun stats in one table
- `src/upgrades.ts` — per-gun upgrade levels and effective stats
- `src/audio/sfxPresets.ts` — procedural SFX preset table
- `src/audio/gameSfx.ts` — Web Audio playback and voice limiting
- `src/juice/juiceConfig.ts` — shake and flash strengths
- `src/juice/juiceFx.ts` — muzzle flash, casings, camera shake, hit-stop
- `src/pixelText.ts` — 3×5 glyphs for the HUD and cards
- `src/textures/weaponChestTextures.ts` — 12×8 AK/minigun chest pixel maps
- `src/pickups/homingLoot.ts` — coin and heart homing texture keys
- `src/proofHook.ts` — `?proof=1` teleport API, absent in normal play
- `src/scenes/PlayScene.ts` — two-level campaign, guns, soldiers, drones, bosses
- `src/enemies/flyer.ts` — scout drones: sine bob, a dive, two hits
- `src/enemies/soldierNav.ts` — ground soldier probes, jumps, drops, stuck retreat
- `src/boss/bossFight.ts` — level 1 walker
- `src/boss/gunshipBoss.ts` — level 2 hovering gunship, bombs, drone summons
- `src/boss/bossController.ts` — shared boss surface for the arena UI
- `src/levels/types.ts` — built-level shapes, flyer triggers, and the arena
- `src/levels/buildLevel.ts` — tile rows to solids, spawns, pits, and the exit
- `src/levels/catalog.ts` — level index, theme, boss kind, flyers, arena
- `src/levels/level1.ts` — jungle, nine screens
- `src/levels/level2.ts` — industrial yard at dusk, nine screens, flyers enabled
- `scripts/proof.mjs` — Playwright proof runner
- `vite.config.ts` — `base: './'`, dev host `127.0.0.1:5173`
- `tsconfig.json` — strict, no unused locals

## Levels

Each level is screens of 24 columns. Each screen body is 10 rows; six sky rows are added above. Tiles are 16px. `.` empty, `#` solid, `=` one-way plank (steel catwalk on level 2), `P` start, `S` runner, `G` soldier who stays put, `A` AK47, `M` minigun, `H` health pack, `E` exit marker. `buildLevel` checks the grid. `levelDef(index)` in `catalog.ts` picks rows, `LEVELn_FLYERS`, arena, theme, and boss. Level 1 has no flyers. Level 2 is the first level with drones. The last screen of each level is a sealed boss arena.

## Campaign flow

Level 1 boss defeat shows **LEVEL 2** (hearts refill; money, guns, ammo, upgrades carry over). Level 2 boss defeat shows **YOU WIN** with score. Game over or win: R/Enter restarts **level 1** with a full reset. `?level=2` skips to level 2 with a fresh run (ignored during `?proof=1` so level 1 proof shots stay stable).

## Constants

- View `384×216`. Run `200`. Jump velocity `-360`. Gravity `1300`. Early-release jump cut `0.45`.
- Guns live in `src/weapons.ts`. Pistol: mag `7`, cooldown `300` ms, reload `1000` ms, infinite reserve, no spread. AK47: full auto `100` ms, mag `30`, reload `1500` ms, reserve `120`, spread `2` px. Minigun: spin `400` ms, then `50` ms, belt `300`, run scale `0.75` while firing.
- Player hearts `5` (`src/tuning.ts`). ~`15%` of soldier/drone kills drop a homing heart (`HEART_DROP_CHANCE`); bosses always drop one. Hearts and coin homing share the same pop-and-home path. Level `H` packs bob in place. Weapon chests (`A` / `M`) sit static on the ground. Per-level ground soldiers: level 1 `2` hits / `56` px/s; level 2 `3` hits / `67` px/s (`level1.ts`, `level2.ts`, `catalog.ts`). Soldier jump and stuck knobs in `tuning.ts`. Kill score `100`. Drone hits `2`, score `150`. Walker: `40` HP, `5000` score, `10` coin burst. Gunship: `50` HP, `8000` score, `16` coin burst; patrol, five-shot burst, ground bomb, two drones; faster patterns at half health. Boss and player rounds stop on solid terrain (one-ways included for boss bolts and bombs). Coin value `8`.

## Controls

Left/Right or A/D run. **Space** or **K** jumps (release early for a shorter hop). **W or Up** aims straight up while held; **L or X** fires in the aim direction (horizontal or up). R reloads. Q cycles owned guns. 1–3 select them. M mutes SFX. Tab or U opens upgrades (pauses); Esc/Tab/U closes. Shop: W/S move, J buys. Player bullets stop on solid `#` terrain; one-way planks still pass through. Pit costs a heart and returns you to last solid ground. R or Enter continues after cards or restarts from game over.

## Conventions

English names and comments. Strict TypeScript. Textures and SFX generated in code. One small playable step per PR. Squash-merge into `main` after `npm run build` and `npm run proof` pass, then delete the branch.

## Proof

`npm run proof` opens `/?proof=1`, exercises level 1 (including chest shots `33-` / `34-`), captures the level 2 card after `toExit()`, then `/?proof=1&level=2` for yard and gunship boss shots (`18-`–`24-`). `window.__proof.teleportTo(x)` stands on the ground at that x. `toExit()` finishes the current level (advance or win card). `bossReady` and `bossTelegraph` gate boss screenshots.