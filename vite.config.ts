import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // ui.test.ts reads the theme tokens from app.css (as ?raw).
    css: { include: [/\/src\/app\.css/] },
  },
});
