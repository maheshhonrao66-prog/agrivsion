import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Serve the Android app download with its proper type, so phones offer to install it.
const apkMime = () => {
  // Must return nothing: a returned function would be run as a post-start hook.
  const setType = (server) => {
    server.middlewares.use((req, res, next) => {
      if (req.url && req.url.split('?')[0].endsWith('.apk')) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      }
      next();
    });
  };
  return { name: 'apk-mime', configureServer: setType, configurePreviewServer: setType };
};

export default defineConfig({
  plugins: [react(), apkMime()],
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
