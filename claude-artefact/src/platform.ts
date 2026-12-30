// Artefaktversionen: confirm() fungerar inte i Claudes ram, så frågan
// visas i en egen ruta på sidan. Här finns också sparstatusen för
// Google Drive, som är artefaktens enda lagring.

export const ARTEFACT: boolean = true;
/** Artefakten har Google Drive via Claude-kopplingen (styrs av ARTEFACT, inte av den här). */
export const GOOGLE: boolean = true;

/** Artefakten har aldrig någon server. */
export const CLOUD: boolean = false;

export { SaveStatus } from "./SaveStatus";
export { useSaveError } from "./useSaveError";

export function confirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-label", message);
    const form = document.createElement("form");
    form.className = "modal";
    const p = document.createElement("p");
    p.textContent = message;
    form.append(p);
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    const spacer = document.createElement("span");
    spacer.className = "spacer";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Avbryt";
    const ok = document.createElement("button");
    ok.type = "submit";
    ok.className = "primary";
    ok.textContent = "OK";
    actions.append(spacer, cancel, ok);
    form.append(actions);
    backdrop.append(form);
    const done = (v: boolean) => {
      backdrop.remove();
      window.removeEventListener("keydown", onKey);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done(false);
    };
    cancel.onclick = () => done(false);
    form.onsubmit = (e) => {
      e.preventDefault();
      done(true);
    };
    window.addEventListener("keydown", onKey);
    document.body.append(backdrop);
    ok.focus();
  });
}
