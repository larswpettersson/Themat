import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Webbappen utan Google: samma kod, men src/platform.ts byts mot
// src/utanGoogle/platform.ts (GOOGLE = false), src/google/drive.ts mot en tom
// ersättare och lagringen mot en egen databas (src/utanGoogle/kv.ts).
// Publiceras under …/Themat/utan-google/.

const repo = path.dirname(fileURLToPath(import.meta.url));
const own = path.join(repo, "src/utanGoogle");
const swaps = new Map([
  [path.join(repo, "src/platform.ts"), path.join(own, "platform.ts")],
  [path.join(repo, "src/google/drive.ts"), path.join(own, "drive.ts")],
]);

function swapModules(): Plugin {
  return {
    name: "themat-utan-google",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (importer?.startsWith(own)) return null;
      if (source === "idb-keyval") return path.join(own, "kv.ts");
      if (!source.startsWith(".")) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      return r ? (swaps.get(r.id.split("?")[0]) ?? r) : null;
    },
  };
}

export default defineConfig({
  base: "./",
  // Egen cache, annars skriver dev-servrarna över varandra.
  cacheDir: path.join(repo, "node_modules/.vite-utan-google"),
  plugins: [swapModules(), react()],
  build: { outDir: path.join(repo, "dist/utan-google"), emptyOutDir: true },
});
