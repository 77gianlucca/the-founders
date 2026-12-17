import { defineConfig } from 'vite';

// Three.js (~600 kB) num chunk próprio: muda raramente, então fica no cache do navegador entre
// deploys do jogo, e o chunk do jogo cai abaixo do aviso de 500 kB.
export default defineConfig({
  build: {
    // three (~520 kB) é uma lib só e não divide mais; o jogo fica ~570 kB. Limite documentado em
    // docs/DEV_LOG.md — se o chunk do jogo passar disso, é hora de lazy-load dos modais.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          return undefined;
        },
      },
    },
  },
});
