import { defineConfig } from 'vite'

// base './' keeps asset paths relative, so dist/ works on GitHub Pages, `npx serve dist`, or any static host.
export default defineConfig({ base: './', build: { target: 'es2020' } })
