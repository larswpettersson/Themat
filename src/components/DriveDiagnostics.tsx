import { useState } from "react";

/**
 * Bara i artefaktversionen: visar vilka Google Drive-verktyg Claude-kopplingen
 * har och vilka argument de tar, så att det går att felsöka på t.ex. en iPad.
 */
export function DriveDiagnostics() {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="hint-text">
        Google Drive nås via Google Drive-kopplingen i Claude (Inställningar → Kopplingar på claude.ai). Första gången
        frågar Claude om artefakten får använda den.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const g = await import("../google/drive");
            const info = (g as unknown as { diagnose?: () => Promise<string> }).diagnose;
            setText(info ? await info() : "Ingen felsökning i den här versionen.");
          } catch (e) {
            setText(e instanceof Error ? e.message : JSON.stringify(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Visa Drive-kopplingens verktyg
      </button>
      {text && (
        <pre className="diagnostics" data-testid="drive-diagnostics">
          {text}
        </pre>
      )}
    </div>
  );
}
