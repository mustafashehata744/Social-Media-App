import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  base: '/Social-Media-App/',
  // Vitest only: the Next build injects the same value through next.config.mjs.
  define: { 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify('/Social-Media-App/') },
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: ['**/src/img/**'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Split the framework and the icon set so a content change does not
        // invalidate the vendor chunk in the browser cache.
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  test: { environment: 'jsdom', globals: true, exclude: ['node_modules/**', 'dist/**', 'e2e/**'] },
})
