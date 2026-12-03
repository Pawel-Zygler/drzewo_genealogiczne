/// <reference types="vitest" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run build:artifact` builds one self-contained page for a Claude artifact
  // (see scripts/build-artifact.mjs); everything else is the GitHub Pages build.
  // `npm run build:cloudflare` builds for the Cloudflare Worker (served from the domain root).
  const artifact = mode === 'artifact';
  const cloudflare = mode === 'cloudflare';
  return {
    plugins: [react()],
    base: artifact ? './' : cloudflare ? '/' : '/drzewo_genealogiczne/', // GitHub Pages repo name
    server: {
      port: 8006,
      // `npm run dev:cloudflare`: the app on Vite, the API on `wrangler dev` (port 8787).
      proxy: cloudflare ? { '/api': 'http://localhost:8787' } : undefined,
    },
    // Unit and integration tests; the Playwright tests in e2e/ run with `npm run test:e2e`.
    test: {
      exclude: [...configDefaults.exclude, 'e2e/**'],
    },
    build: artifact
      ? {
          outDir: 'dist-artifact',
          assetsInlineLimit: 100_000_000,
          cssCodeSplit: false,
          modulePreload: false,
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : cloudflare
        ? { outDir: 'dist-cloudflare' }
        : undefined,
  }
})
