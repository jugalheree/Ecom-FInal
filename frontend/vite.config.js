import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          query:  ['@tanstack/react-query', '@tanstack/react-query-devtools'],
          charts: ['recharts'],
          state: ['zustand'],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
})
