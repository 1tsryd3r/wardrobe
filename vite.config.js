import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:3123',
      '/pictures': 'http://localhost:3123',
      '/thumbs': 'http://localhost:3123',
    },
  },
  test: {
    environment: 'node',
  },
});
