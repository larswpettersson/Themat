// Artefaktversionen: confirm() och prompt() fungerar inte i Claudes ram, så
// frågorna visas i en egen ruta på sidan. Här finns också sparstatusen för
// Google Drive, som är artefaktens enda lagring.

export const ARTEFACT: boolean = true;
/** Artefakten har Google Drive via Claude-kopplingen (styrs av ARTEFACT, inte av den här). */
export const GOOGLE: boolean = true;

/** Artefakten har aldrig någon server. */
export const CLOUD: boolean = false;

export { SaveStatus } from "./SaveStatus";

function dialog(message: string, input: string | null): Promise<string | null> {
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
    let field: HTMLInputElement | null = null;
    if (input !== null) {
      field = document.createElement("input");
      field.value = input;
      field.setAttribute("aria-label", message);
      form.append(field);
    }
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
    const done = (v: string | null) => {
      backdrop.remove();
      window.removeEventListener("keydown", onKey);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done(null);
    };
    cancel.onclick = () => done(null);
    form.onsubmit = (e) => {
      e.preventDefault();
      done(field ? field.value : "ok");
    };
    window.addEventListener("keydown", onKey);
    document.body.append(backdrop);
    (field ?? ok).focus();
    field?.select();
  });
}

export async function confirmDialog(message: string): Promise<boolean> {
  return (await dialog(message, null)) !== null;
}

export async function promptDialog(message: string, value = ""): Promise<string | null> {
  return dialog(message, value);
}
