import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const proofRuntime =
    mode === 'proof' || mode === 'development'
      ? fileURLToPath(new URL('./src/proof/runtime.proof.ts', import.meta.url))
      : fileURLToPath(new URL('./src/proof/runtime.stub.ts', import.meta.url));

  return {
    base: './',
    resolve: {
      alias: {
        // Arcade + WebGL only — drops Matter, Spine, and other unused Phaser backends.
        phaser: 'phaser/dist/phaser-arcade-physics.js',
        '#proof-runtime': proofRuntime,
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
  };
});
