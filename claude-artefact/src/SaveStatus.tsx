import { Cloud, CloudAlert, CloudCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { onSaveState, type SaveState } from "./kv";

/** "Sparat i Drive" / "Sparar…" / "Inte sparat", i verktygsraden. En ikon när raden är smal. */
export function SaveStatus({ testId }: { testId?: string }) {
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
  const Icon = s.kind === "error" ? CloudAlert : s.kind === "saved" ? CloudCheck : Cloud;
  return (
    <span
      className={`save-status ${s.kind}`}
      data-testid={testId}
      title={s.kind === "error" ? s.message : undefined}
    >
      <Icon className="save-icon" size={20} strokeWidth={1.8} aria-hidden />
      <span className="save-text">
        {text}
        {!testId && s.kind === "error" && <small>{s.message}</small>}
      </span>
    </span>
  );
}
