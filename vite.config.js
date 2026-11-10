import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: { port: 5173, fs: { allow: ['.'] } },
  worker: { format: 'es' },
  // two pages: the app and the presenter window
  build: { rollupOptions: { input: { main: resolve('index.html'), presenter: resolve('presenter.html') } } },
  test: { include: ['tests/unit/**/*.test.js'] },
});
