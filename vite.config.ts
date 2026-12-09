import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  resolve: {
    alias: {
      // Arcade + WebGL only — drops Matter, Spine, and other unused Phaser backends.
      phaser: 'phaser/dist/phaser-arcade-physics.js',
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
});
