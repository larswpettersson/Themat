import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relativa sökvägar, så att appen fungerar under en undermapp
  // som https://larswpettersson.github.io/themat/
  base: './',
})
