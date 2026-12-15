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
      <h3>Blocken i Google Drive</h3>
      <p className="hint-text">
        Varje block sparas automatiskt som en fil i mappen Themat i din Google Drive, med blockets namn och slutet .themat.json. Listan
        över block i appen är de filerna. Drive nås via Google Drive-kopplingen i Claude (Inställningar → Kopplingar på
        claude.ai); första gången frågar Claude om Themat får använda den.
      </p>
      <p className="hint-text">
        <strong>Raderat ett block av misstag?</strong> Det ligger i papperskorgen i Google Drive i 30 dagar. Öppna{" "}
        <a href="https://drive.google.com/drive/trash" target="_blank" rel="noreferrer">
          papperskorgen i Google Drive
        </a>
        , välj filen och Återställ.
      </p>
      <p className="hint-text">
        <strong>Vill du tillbaka till en äldre version?</strong> Varje gång blocket sparas läggs den förra versionen i
        papperskorgen, så äldre versioner finns också där i 30 dagar. Återställ den du vill ha; då syns den i listan
        bredvid den nya.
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
