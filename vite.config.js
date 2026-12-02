import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// base './' permite desplegar tanto en la raíz (Netlify) como en un subpath (GitHub Pages).
export default defineConfig({
  plugins: [svelte()],
  base: './',
  build: { chunkSizeWarningLimit: 1800 },
});
