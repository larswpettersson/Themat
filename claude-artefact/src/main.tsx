// Startar samma app som webbversionen; modulerna som skiljer byts ut i vite.config.ts.
import "../../src/main.tsx";
import { useStore } from "../../src/store";
import { storageKind } from "./kv";

void storageKind().then((kind) => {
  if (kind === "konto") return;
  useStore.getState().setNotice({
    kind: "info",
    message:
      kind === "webbläsare"
        ? "Blocken sparas bara i den här webbläsaren, inte i ditt Claude-konto."
        : "Blocken sparas inte. Öppna Themat i Claude (appen eller claude.ai) för att spara dem.",
  });
});
