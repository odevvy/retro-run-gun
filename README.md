# retro-run-gun

A small original side-scrolling run-and-gun: two levels, arcade movement, and crisp 384×216 pixel art. The pacing and feel borrow from classic run-and-gun shooters without using third-party names or assets.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The title screen starts the campaign when you confirm (see controls below).

Production build:

```bash
npm run font    # bake Silkscreen into public/fonts/ (needed after font source changes)
npm run build
npm run preview # optional: serve dist/
```

### npm scripts (from `package.json`)

| Script | Purpose |
|--------|---------|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc --noEmit` then Vite production bundle |
| `npm run preview` | Preview the `dist/` build |
| `npm run font` | Generate `public/fonts/silkscreen.png` and `silkscreen.xml` |
| `npm run proof` | Playwright screenshot harness (`scripts/proof.mjs`) |
| `npm run bench` | Runtime bench (`scripts/bench-runtime.mjs`) |

Other `capture-*` and `*-feel-video` scripts in `package.json` are maintainer screenshot or video tools. There is no `npm test` script.

Debug: append `?level=2` to the play URL for a fresh level 2 run (ignored when `?proof=1` is set).

## Controls

Bindings are defined in `src/scenes/PlayScene.ts` (`bindKeys`) and `src/scenes/TitleScene.ts`.

| Action | Keys |
|--------|------|
| Move left / right | Arrow Left / Right, **A**, **D** |
| Jump (ground only; release early for a shorter hop) | **Space**, **K** |
| Aim straight up while held | **W**, Arrow Up |
| Shoot (horizontal or up while aiming up) | **L**, **X** (hold for auto weapons) |
| Reload | **R** (no-op on minigun; firing on an empty mag starts reload when reserve allows) |
| Cycle owned weapon | **Q** |
| Select weapon slot | **1** DEAGLE, **2** AK47, **3** MINIGUN (only if owned) |
| Mute / unmute SFX | **M** |
| Upgrade shop (pauses physics) | **Tab**, **U** |
| Close upgrade shop | **Esc**, **Tab**, **U** |
| Move highlight in upgrade shop | **W** / Arrow Up, **S** / Arrow Down |
| Buy highlighted upgrade | **J**, **Enter** |
| Drop through one-way platform (while standing on it) | **S**, Arrow Down |
| Title: start game | **Enter**, **Space**, **J**, **L** |
| After game over, level clear, or win card | **Enter** (on-screen prompt); **R** also restarts in code |

End-of-run overlays show **ENTER** in the text; **Enter** and **R** both accept (`pollRestart` in `PlayScene.ts`).

## Gameplay overview

### View and flow

- Internal resolution **384×216**, integer-scaled with `pixelArt: true` and `roundPixels: true` (`src/main.ts`).
- **Level 1** (jungle): nine screens, walker boss **WALKER**, no flyers (`src/levels/catalog.ts`).
- **Level 2** (yard): nine screens, scout drones, gunship boss **GUNSHIP**.
- Defeating the level 1 boss shows a **LEVEL 2** card; continuing starts level 2 with score, money, weapons, ammo, and upgrades carried forward and **3** continue credits (`LEVEL2_START_CREDITS` in `src/tuning.ts`). Hearts refill when a level loads (`health = MAX_HEALTH` in `PlayScene` `init`).
- Defeating the level 2 boss shows **YOU WIN**; restart from either end card resets to a fresh level 1 run.
- Stepping into the boss arena locks the camera; the boss name and HP bar appear at the top (`drawBossBar`).

### Player

- **5** hearts (`MAX_HEALTH`). Contact with soldiers, drones, bosses, or enemy shots costs one heart, knockback, and brief invulnerability (`src/tuning.ts`, `src/constants.ts`).
- Falling into a pit costs a heart and places you back on safe ground tracked while you play (`safeX` / `safeY`).
- On level **2+**, lethal damage with credits remaining spends **1** credit, refills hearts, and shows a short **CONTINUE** banner instead of game over. Level **1** deaths always game over.

### Weapons

Defined in `src/weapons.ts`:

| Id | HUD name | Notes |
|----|----------|--------|
| `deagle` | DEAGLE | Default pistol; 7-round mag; 300 ms between shots; 1000 ms reload; infinite reserve |
| `ak47` | AK47 | Full auto; 30-round mag; 120-round reserve; reloads |
| `minigun` | MINIGUN | 400 ms spin-up, then full auto; 300-round belt; no reload; slower run speed while firing |

Pick up **AK47** and **MINIGUN** from chest sprites placed on the level (`A` / `M` tiles in `src/levels/level1.ts` and `level2.ts`). Touch a chest to equip that weapon.

### Upgrades

Open the shop with **Tab** or **U**. Rows appear per **owned** weapon for damage, fire rate, magazine, and reload (reload omitted when the gun does not reload). Up to **3** levels each; costs scale in `src/upgrades.ts`. Purchases spend **money** coins collected in the run.

### Pickups and economy

- Enemies drop homing **coins** (value **8**, `COIN_VALUE`) and sometimes homing **hearts** (`HEART_DROP_CHANCE` in `src/tuning.ts`).
- Static **H** health packs on the map restore one heart when walked over.
- Soldier kills add **100** score (`KILL_SCORE`); flyer kills add **150** (`FLYER_SCORE` in `src/enemies/flyer.ts`).

### Enemies and bosses

- Ground soldiers: level 1 takes **2** hits, level 2 takes **3** (`catalog.ts`).
- Level 2 **flyers** spawn from triggers in `level2.ts` (capped in `tuning.ts`).
- **Walker** (level 1) and **gunship** (level 2) logic live in `src/boss/bossFight.ts` and `src/boss/gunshipBoss.ts`.

## Project layout (high level)

| Path | Role |
|------|------|
| `index.html` | Page shell |
| `src/main.ts` | Phaser config and scene list |
| `src/scenes/FontBootScene.ts` | Loads bitmap font |
| `src/scenes/TitleScene.ts` | Title loop |
| `src/scenes/PlayScene.ts` | Campaign, combat, HUD, menus |
| `src/scenes/play/` | HUD, upgrade menu, proof hooks |
| `src/levels/` | Level grids, `buildLevel`, `catalog` |
| `src/weapons.ts`, `src/upgrades.ts`, `src/tuning.ts` | Combat and economy numbers |
| `src/boss/` | Boss fights and arena UI layout |
| `src/textures/` | Procedural sprites (player, enemies, chests, guns) |
| `src/audio/` | Procedural SFX |
| `public/fonts/` | Baked Silkscreen bitmap font |
| `assets/fonts/` | Silkscreen TTF and license |
| `scripts/` | Proof, capture, and tooling |

## Tech stack

- **TypeScript** (strict), **Vite 8**, **Phaser 3.90** arcade physics
- Pixel-perfect rendering at **384×216** with nearest-neighbor scaling

## Fonts

UI uses **Silkscreen** (SIL Open Font License 1.1). Source: `assets/fonts/Silkscreen-Regular.ttf` and `OFL.txt`. Run `npm run font` to regenerate `public/fonts/silkscreen.png` and `silkscreen.xml` for `BitmapText`.