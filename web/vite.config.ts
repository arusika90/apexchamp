import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Экраны ходят в API по адресу /api. Локально Vite пересылает эти запросы на сервер (server/, порт 8787),
// на боевом сервере то же самое делает веб-сервер перед приложением.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    fs: { allow: ['..'] }, // дизайн-система лежит в ../app/css
    proxy: { '/api': { target: 'http://127.0.0.1:8787', rewrite: (p) => p.replace(/^\/api/, '') } },
  },
});
