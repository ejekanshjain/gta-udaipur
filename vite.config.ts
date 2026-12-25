import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative addresses let the built game run from any folder of a site.
  base: './',
  plugins: [react(), tailwindcss()]
})
