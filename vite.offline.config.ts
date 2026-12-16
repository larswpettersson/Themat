import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeConfig, type Plugin, type UserConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import utanGoogle from "./vite.utan-google.config.ts";

// Versionen utan Google som EN html-fil (Themat.html) med all kod, alla stilar och
// typsnittet inuti, så att den kan laddas ner och öppnas på datorn utan internet.
// Läggs bredvid webbversionen: …/Themat/utan-google/Themat.html.

const repo = path.dirname(fileURLToPath(import.meta.url));

/** index.html → Themat.html, så att filen får ett namn som går att känna igen. */
function rename(): Plugin {
  return {
    name: "themat-offline-namn",
    enforce: "post",
    generateBundle(_opts, bundle) {
      const html = bundle["index.html"];
      if (html) html.fileName = "Themat.html";
    },
  };
}

export default mergeConfig(utanGoogle as UserConfig, {
  cacheDir: path.join(repo, "node_modules/.vite-offline"),
  plugins: [viteSingleFile({ removeViteModuleLoader: true }), rename()],
  build: {
    // Bredvid webbversionen utan Google (som byggs först och tömmer mappen).
    outDir: path.join(repo, "dist/utan-google"),
    emptyOutDir: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
  },
});
