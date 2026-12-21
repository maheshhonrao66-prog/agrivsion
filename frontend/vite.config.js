import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The built site, for phones: `npm run preview` (port 4173), optionally behind
  // a Cloudflare quick tunnel for an https address. Uses the same /api proxy.
  preview: {
    port: 4173,
    host: true,
    allowedHosts: ['.trycloudflare.com'],
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      }
    }
  }
});
