import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// Artefaktversionen av Themat: samma kod som webbappen (../src), men några
// moduler byts ut mot versioner som använder Claudes artefakt-API:
//   handledaren  → sample (Claude på användarens konto, ingen API-nyckel)
//   lagringen    → db (privat per användare i Claude-kontot)
//   Google Drive → mcp (användarens Google Drive-koppling i Claude)
//   spara fil    → downloads
//   rösten       → dictation och tts, där de finns
//   mappar, utskrift och kamera finns inte i artefakten.

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const own = path.join(here, "src");

const swaps = new Map(
  Object.entries({
    "src/platform.ts": "platform.ts",
    "src/voice.ts": "voice.ts",
    "src/tutor/client.ts": "client.ts",
    "src/google/drive.ts": "drive.ts",
    "src/folder.ts": "folder.ts",
    "src/localFile.ts": "localFile.ts",
  }).map(([from, to]) => [path.join(repo, from), path.join(own, to)]),
);

function swapModules(): Plugin {
  return {
    name: "themat-artefakt",
    enforce: "pre",
    async resolveId(source, importer, options) {
      // Lagringen: idb-keyval byts mot Claudes db (utom i ersättaren själv).
      if (source === "idb-keyval" && importer && !importer.startsWith(own)) return path.join(own, "kv.ts");
      if (!source.startsWith(".")) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!r) return null;
      return swaps.get(r.id.split("?")[0]) ?? r;
    },
  };
}

export default defineConfig({
  root: here,
  base: "./",
  // Egen cache, annars skriver webbappens och artefaktens dev-servrar över varandra.
  cacheDir: path.join(here, "node_modules/.vite"),
  plugins: [swapModules(), react()],
  build: { outDir: path.join(here, "dist"), emptyOutDir: true },
  server: { fs: { allow: [repo] } },
});
