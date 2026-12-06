import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Fixed port: the backend allows only this origin through CORS_ORIGINS (http://localhost:5173).
// If 5173 is busy, Vite fails instead of moving to 5174, where every request would be blocked.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
});
