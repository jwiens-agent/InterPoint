import { defineConfig } from 'vite';
export default defineConfig({
  server: { port: 5173, fs: { allow: ['.'] } },
  worker: { format: 'es' },
  test: { include: ['tests/unit/**/*.test.js'] },
});
