import { useEffect, useState } from "react";
import { useStore } from "./store";

export const FULLSCREEN_TIP = "Helskärm: tangenten med en ruta med hörn (ovanför 5), eller F11.";

/** Växlar helskärm. Behövs i surfplattläge, där tangentbordet är avstängt. */
export async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    useStore.getState().setNotice({ kind: "info", message: FULLSCREEN_TIP });
  }
}

export function useIsFullscreen(): boolean {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const update = () => setOn(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  return on;
}
