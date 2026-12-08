import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base path so it works seamlessly on any GitHub Pages URL (user.github.io/repo/)
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
