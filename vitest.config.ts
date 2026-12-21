import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// Unit tests only: the Next build owns the app build. Vitest needs the JSX
// transform, the `@/` alias and the base path the deployed site is served from.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
    env: { NEXT_PUBLIC_BASE_PATH: '/Social-Media-App/' },
  },
})
