import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
      // Proxy API calls to the Express server in development
      proxy: {
        '/api': {
          target: `http://localhost:${env.SERVER_PORT || 8080}`,
          changeOrigin: true,
          // Prevent Vite from crashing when backend is down
          configure: (proxy) => {
            proxy.on('error', (err, _req, res) => {
              console.warn(`[vite proxy] Backend unavailable: ${err.message}`);
              if (res && 'writeHead' in res && !res.headersSent) {
                (res as any).writeHead(502, { 'Content-Type': 'application/json' });
                (res as any).end(JSON.stringify({ error: 'Backend server is not running. Start it with: node server/server.js' }));
              }
            });
          }
        }
      }
    },
    plugins: [react()],
    // LOCAL DEV ONLY: Inject API keys so frontend can call Gemini directly.
    // In production build (Docker/Cloud Run), .env is absent → keys are empty strings
    // → USE_DIRECT_SDK = false → frontend routes through /api/gemini server proxy.
    // NEVER commit .env files — they are in .gitignore.
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(mode === 'production' ? '' : (env.GEMINI_API_KEY || '')),
      'process.env.ANTHROPIC_API_KEY': JSON.stringify(mode === 'production' ? '' : (env.ANTHROPIC_API_KEY || '')),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('.', import.meta.url)),
      }
    }
  };
});
