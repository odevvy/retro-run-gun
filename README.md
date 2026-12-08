# retro-run-gun

Retro pixel-art side-scrolling run-and-gun. TypeScript, Vite, and Phaser 3 with arcade physics. The view is 384×216. Level 1 is a jungle outpost about nine screens wide: steps, platforms, three pits, and a gate at the end.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173

## Controls

- Run left / right: Left, Right, A, D
- Jump: Space, W, or Up, only while on the ground
- Release jump early for a shorter hop
- Shoot: J or X, one shot per press
- Reload: R, or shoot with an empty magazine
- After game over or level clear: R or Enter plays again

The pistol holds 7 rounds, fires about three times a second, and takes a second to reload. You cannot fire while reloading. Ammo, hearts, and score sit along the top of the screen.

You have 3 hearts. Touching a soldier costs one, knocks you back, and blinks you for about a second. Falling into a pit does the same and puts you back on the last ground you stood on. The last heart ends the run.

A soldier falls on the second pistol hit and that kill adds 100 points. The first hit flashes them white and shoves them two pixels along the bullet. Runners come in as you reach them. A couple of soldiers stay on the platforms. The gate at the end shows `LEVEL CLEAR`.

## Build

```bash
npm run build
npm run proof
```

`npm run proof` serves the build and writes four screenshots to `proof/`. Set `PROOF_DIR` to choose another folder.
