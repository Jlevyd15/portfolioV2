import { defineConfig } from 'vite';

// Vercel serves the build folder. Three.js is one large chunk, loaded after the page itself.
export default defineConfig({ build: { outDir: 'build', target: 'es2022', chunkSizeWarningLimit: 900 } });
