import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.NETLIFY === 'true'
    ? '/'
    : '/Poka-gorit-fonar-version-simon/',

  build: {
    modulePreload: { polyfill: false },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
