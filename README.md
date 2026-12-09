# retro-run-gun

Retro pixel-art side-scrolling run-and-gun. TypeScript, Vite, and Phaser 3 with arcade physics. The view is 384×216. A two-level campaign: jungle outpost (nine screens, walker boss) then an industrial yard (gunship boss). Flyers appear in level 2.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173

## Controls

- Run left / right: Left, Right, A, D
- Jump: Space or K, only while on the ground
- Aim up (while held): W or Up
- Release jump early for a shorter hop
- Shoot: L or X. The pistol is one shot per press. The AK47 and the minigun fire while the key is held
- Reload: R, or shoot with an empty magazine. The minigun has no reload
- Switch gun: Q cycles, or 1 / 2 / 3
- Upgrade shop (Tab or U): W/S move, J buys, Esc/Tab/U close
- After game over or level clear: R or Enter plays again

The pistol is always carried, with infinite reserve: 7 rounds, about three shots a second, one second to reload. The AK47 and the minigun are pickups on the level. Touching one equips it. The HUD shows the gun name and ammo. An empty AK47 reserve or an empty minigun belt drops that gun and returns the pistol. You cannot fire while reloading.

You have 5 hearts. Touching a soldier or a scout drone costs one, knocks you back, and blinks you for about a second. An enemy shot does the same. Falling into a pit costs a heart and puts you back on the last ground you stood on. The last heart ends the run.

A soldier falls on the second bullet and that kill adds 100 points. The first hit flashes them white and shoves them two pixels along the bullet. Runners come in as you reach them. A couple of soldiers stay on the platforms. Level 2 adds drones that fly in from the side, bob, and sometimes dive; they take two hits and are worth 150 points.

Each level ends in a sealed arena. The view locks when you step in. Level 1’s walker flashes before it attacks, then fires a slow shot, a spread, and summons soldiers. Beating it shows **LEVEL 2** and carries money and guns forward. Level 2’s gunship patrols overhead with bursts, bombs, and drones. Beating it shows **YOU WIN**.

## Fonts

UI text uses **Silkscreen** (SIL Open Font License 1.1, Jason Kottke). The font files live under `assets/fonts/` (`Silkscreen-Regular.ttf` and `OFL.txt`). At build time we bake a nearest-neighbor **bitmap font** into `public/fonts/silkscreen.png` + `silkscreen.xml` (`npm run font`) so Phaser `BitmapText` stays pixel-crisp at 384×216 with no runtime CDN or WebFont blur.

## Build

```bash
npm install
npm run font
npm run build
npm run proof
```

`npm run proof` serves the build and writes screenshots to `proof/`. Set `PROOF_DIR` to choose another folder.
