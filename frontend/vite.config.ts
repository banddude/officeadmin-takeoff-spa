import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  clearScreen: false,
  // Tauri desktop needs relative asset URLs; the Books deployment builds
  // with VITE_BASE=/takeoff/ so assets resolve from the mounted path.
  base: process.env.VITE_BASE || './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 1420,
    cors: true,
    strictPort: true,
  }
})
