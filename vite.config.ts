import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// RutaYa · configuración de Vite.
// base '/rutaya/' es obligatorio para GitHub Pages (https://konfiozinc.github.io/rutaya/).
export default defineConfig({
  plugins: [react()],
  base: '/rutaya/',
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
