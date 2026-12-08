# retro-run-gun

Retro pixel-art side-scrolling run-and-gun. TypeScript, Vite, and Phaser 3 with arcade physics. The stage is a low 384×216 view over a ground about four screens wide. You start with a heavy pistol. Soldiers run in from off-screen along the ground.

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
- After game over: R or Enter restarts the run

The pistol holds 7 rounds, fires about three times a second, and takes a second to reload. You cannot fire while reloading. Ammo, hearts, and score sit along the top of the screen.

You have 3 hearts. Touching a soldier costs one, knocks you back, and blinks you for about a second. A soldier falls on the second pistol hit and that kill adds 100 points. The first hit flashes them white and shoves them two pixels along the bullet; they keep chasing. At 0 hearts the run freezes until you restart.

## Build

```bash
npm run build
```
