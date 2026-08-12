import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Split the heavy visual libraries so the first paint is not blocked
        // by the map and chart bundles.
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          map: ['leaflet', 'react-leaflet'],
          motion: ['motion', 'gsap'],
        },
      },
    },
  },
  server: {
    port: 5173,
    open: true,
    proxy: {
      // Optional Express backend (npm run server). Safe to leave unused —
      // the frontend falls back to the local rule-based AI when it is offline.
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
