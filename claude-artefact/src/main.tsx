// Startar samma app som webbversionen; modulerna som skiljer byts ut i vite.config.ts.
import "../../src/main.tsx";
import { useStore } from "../../src/store";
import { onSaveState } from "./kv";

// Fel mot Google Drive visas som ett meddelande högst upp (en gång per nytt fel).
let shown = "";
onSaveState((s) => {
  if (s.kind !== "error") {
    shown = "";
    return;
  }
  if (s.message === shown) return;
  shown = s.message;
  useStore.getState().setNotice({ kind: "error", message: `Inte sparat i Google Drive. ${s.message}` });
});
