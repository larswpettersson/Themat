import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Relativa sökvägar, så att appen fungerar under en undermapp
  // som https://larswpettersson.github.io/Themat/
  base: './',
  // rost.html: verktyget där en vuxen skapar ljud till explanogram. Finns inte i webbtjänsten.
  build: { rolldownOptions: { input: mode === 'cloud' ? ['index.html'] : ['index.html', 'rost.html'] } },
}))
