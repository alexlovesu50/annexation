import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string; securityPatch: string };

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __SECURITY_PATCH__: JSON.stringify(pkg.securityPatch) },
  root: 'src/client',
  publicDir: '../../public',
  build: {
    outDir: '../../dist', emptyOutDir: true,
    // three.js in its own file: cached across deploys, and only fetched once a game opens
    rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
  server: {
    port: 5173,
    proxy: { '/socket.io': { target: 'http://localhost:3001', ws: true }, '/api': 'http://localhost:3001' },
  },
  test: { root: '.', include: ['tests/**/*.test.ts'] },
} as any);
