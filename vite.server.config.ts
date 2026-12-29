import { defineConfig } from "vite";

// Bygger servern (server/) till en enda fil, så att containern inte behöver node_modules.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: "server/index.ts",
    outDir: "dist-server",
    emptyOutDir: true,
    target: "node22",
    rolldownOptions: { external: ["pg-native"], output: { entryFileNames: "index.mjs", codeSplitting: false } },
  },
  ssr: { noExternal: true },
});
