import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build:single` makes one self-contained HTML file (used for the shareable hosted version).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react()],
  build: mode === 'single' ? { assetsInlineLimit: 100_000_000, outDir: 'dist-single', chunkSizeWarningLimit: 3000 } : { chunkSizeWarningLimit: 3000 },
  server: { host: true, port: 5180, proxy: { '/api': 'http://localhost:8790' } },
}));
