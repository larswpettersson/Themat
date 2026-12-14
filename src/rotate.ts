import { useStore } from "./store";

export const ROTATE_TIP =
  "Vrid skärmen med Ctrl + Shift + ⟳ (uppdatera-tangenten, ovanför 3–4). Tryck igen för att vrida vidare.";

/**
 * Försöker växla mellan stående och liggande. Webbsidor får bara låsa
 * orienteringen i helskärm och bara på vissa enheter (t.ex. Chromebook i
 * surfplattläge). Går det inte visas kortkommandot i stället.
 */
export async function rotateScreen(): Promise<void> {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  let enteredFullscreen = false;
  try {
    if (!orientation?.lock) throw new Error("no lock");
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      enteredFullscreen = true;
    }
    const next = orientation.type.startsWith("portrait") ? "landscape" : "portrait";
    await orientation.lock(next);
    useStore.getState().setNotice({ kind: "info", message: "Skärmen vreds. Tryck Esc för att lämna helskärm." });
  } catch {
    if (enteredFullscreen) await document.exitFullscreen().catch(() => {});
    useStore.getState().setNotice({ kind: "info", message: ROTATE_TIP });
  }
}
