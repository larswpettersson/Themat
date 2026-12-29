import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** LGPL kräver att licensen följer med MP3-kodaren som rost.html använder. */
const licens: Plugin = {
  name: 'licens',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'licenser/lamejs.txt', source: readFileSync('licenser/lamejs.txt', 'utf8') })
  },
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode !== 'cloud' && licens],
  // Relativa sökvägar, så att appen fungerar under en undermapp
  // som https://larswpettersson.github.io/Themat/
  base: './',
  // Hämtas först vid en inspelning. Utan raden laddar dev-servern om sidan mitt i.
  optimizeDeps: { include: ['@breezystack/lamejs'] },
  // rost.html: verktyget där en vuxen skapar ljud till explanogram. Finns inte i webbtjänsten.
  build: { rolldownOptions: { input: mode === 'cloud' ? ['index.html'] : ['index.html', 'rost.html'] } },
}))
