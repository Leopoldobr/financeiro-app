import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Desenvolvimento: a tela roda em http://localhost:5173 e as chamadas
// /api/... são repassadas (proxy) para o backend em 127.0.0.1:3001,
// sem precisar de CORS no dia a dia. Para apontar para outro backend,
// use VITE_API_URL (veja .env.example) — aí quem libera é o CORS do
// backend (FINFAM_CORS_ORIGIN).
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
});
