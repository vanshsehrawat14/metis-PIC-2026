import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_API_URL || 'http://127.0.0.1:8000';

  return {
    // This SPA is deployed at the site root, so assets must resolve from `/`.
    // Relative asset URLs break deep-link refreshes like `/runs/:id` because
    // nested `/runs/assets/*` requests can be rewritten back to index.html.
    base: '/',
    plugins: [react()],
    server: {
      port: Number(env.VITE_PORT) || 5173,
      strictPort: false,
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
