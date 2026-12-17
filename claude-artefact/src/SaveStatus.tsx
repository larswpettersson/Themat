import { useEffect, useState } from "react";
import { onSaveState, type SaveState } from "./kv";

/** "Sparat i Drive" / "Sparar…" / "Inte sparat", i verktygsraden. */
export function SaveStatus() {
  const [s, setS] = useState<SaveState>({ kind: "idle" });
  useEffect(() => onSaveState(setS), []);
  if (s.kind === "idle") return null;
  const text =
    s.kind === "pending"
      ? "Sparas snart"
      : s.kind === "saving"
        ? "Sparar…"
        : s.kind === "saved"
          ? "Sparat i Drive"
          : "Inte sparat";
  return (
    <span
      className={`save-status ${s.kind}`}
      data-testid="save-status"
      data-tip={s.kind === "error" ? s.message : undefined}
    >
      {text}
    </span>
  );
}
