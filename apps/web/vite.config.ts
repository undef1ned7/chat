import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', '');
  return {
    envDir: '../..',
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    preview: {
      proxy: {
        '/health': env.API_PROXY_TARGET || 'http://localhost:3000',
        '/api': env.API_PROXY_TARGET || 'http://localhost:3000',
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/health': env.API_PROXY_TARGET || 'http://localhost:3000',
        '/api': env.API_PROXY_TARGET || 'http://localhost:3000',
      },
    },
  };
});
