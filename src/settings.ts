import { ARTEFACT, CLOUD } from "./platform";
import type { Effort } from "./tutor/prompt";

// Inställningarna som sparas på enheten.

export const SETTINGS_KEY = "themat.settings";
/** Artefakten använder Claude-kontot, och webbtjänsten serverns nyckel. */
export const NEEDS_KEY = !ARTEFACT && !CLOUD;

export interface Settings {
  /** Använd AI. Gäller bara när AI finns, se hasAi. */
  ai: boolean;
  apiKey: string;
  /** Hur länge handledaren tänker: snabb (low), mellan (medium) eller noggrann (high). */
  effort: Effort;
  /** OAuth-klient-ID från Google Cloud, för att spara i Google Drive. Inte hemligt. */
  googleClientId: string;
  /** Läs upp nya handledartips direkt. Högtalarknappen i bubblan fungerar alltid. */
  readAloud: boolean;
  /** Rösten som läser upp, "" = automatiskt. */
  voice: string;
}

/** Är AI på? I webbappen krävs också en nyckel, så utan nyckel är AI av från början. */
export const hasAi = (s: Pick<Settings, "ai" | "apiKey">, needsKey = NEEDS_KEY): boolean => s.ai && (!needsKey || !!s.apiKey);

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    const effort: Effort = ["low", "medium", "high"].includes(s.effort) ? s.effort : "low";
    return { ai: s.ai !== false, apiKey: s.apiKey ?? "", effort, googleClientId: s.googleClientId ?? "", readAloud: s.readAloud === true, voice: typeof s.voice === "string" ? s.voice : "" };
  } catch {
    return { ai: true, apiKey: "", effort: "low", googleClientId: "", readAloud: false, voice: "" };
  }
}
