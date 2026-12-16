import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  // Adresse du backend pour le proxy de développement (frontend/.env ou variable d'environnement)
  const API = loadEnv(mode, process.cwd(), 'HOLOVAULT_').HOLOVAULT_API || 'http://127.0.0.1:4000';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: API, changeOrigin: false },
        '/img': { target: API, changeOrigin: false },
      },
    },
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: (id) => (id.includes('node_modules/react') || id.includes('node_modules/scheduler') ? 'react' : undefined),
        },
      },
    },
  };
});
