import { useState } from "react";
import { fileName, SUBJECTS, yymmdd } from "../google/fileName";
import { useStore } from "../store";
import { ARTEFACT, GOOGLE } from "../platform";

const LAST_SUBJECT = "themat.lastSubject";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Spara blocket: välj ämne och namn, datumet sätts automatiskt. */
export function SaveDialog() {
  const open = useStore((s) => s.saveOpen);
  return open ? <SaveForm /> : null;
}

function SaveForm() {
  const nb = useStore((s) => s.notebook);
  const hasClientId = useStore(
    (s) => ARTEFACT || (GOOGLE && !!s.settings.googleClientId),
  );
  const { setSaveOpen, printAs, saveFile, saveToDrive } = useStore.getState();
  const [subject, setSubject] = useState(
    nb?.drive?.subject ?? safeGet(LAST_SUBJECT) ?? "matte",
  );
  const [name, setName] = useState(nb?.drive?.name ?? "uppgift");
  const [date] = useState(() => nb?.drive?.date ?? yymmdd(new Date()));
  const preview = fileName(subject, date, name);
  const remember = () => {
    try {
      localStorage.setItem(LAST_SUBJECT, subject);
    } catch {
      /* ingen localStorage i artefakten */
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Spara">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          remember();
          void saveFile(subject, name);
        }}
      >
        <h2>Spara</h2>
        <label>
          Ämne
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          Namn
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="uppgift"
          />
        </label>
        <p>
          Filnamn: <strong data-testid="file-name">{preview}</strong>
        </p>
        {ARTEFACT ? (
          <p className="hint-text">
            Blocken sparas automatiskt i ditt Claude-konto.{" "}
            <em>Spara som fil</em> ger en fil att öppna igen.{" "}
            <em>Spara i Google Drive</em> sparar ett Word-dokument och blocket i
            din Drive, via Google Drive-kopplingen i Claude.
          </p>
        ) : (
          <p className="hint-text">
            <em>Spara som fil</em> sparar blocket så att du kan öppna det igen
            och jobba vidare (mappikonen).
            {GOOGLE &&
              " Välj Google Drive i Filer-rutan så finns det kvar."}{" "}
            <em>Skriv ut / PDF</em> ger en fil att visa eller lämna in.
          </p>
        )}
        <div className="modal-actions">
          <button type="button" onClick={() => setSaveOpen(false)}>
            Avbryt
          </button>
          <span className="spacer" />
          {!ARTEFACT && (
            <button
              type="button"
              onClick={() => {
                remember();
                printAs(subject, name);
              }}
              title={
                GOOGLE
                  ? "Öppnar utskriftsrutan. Välj Spara på Google Drive eller Spara som PDF."
                  : "Öppnar utskriftsrutan. Välj Spara som PDF."
              }
            >
              Skriv ut / PDF
            </button>
          )}
          <button
            type="submit"
            className="primary"
            title={
              GOOGLE
                ? "Sparar blocket som fil så att du kan jobba vidare senare. Välj gärna Google Drive i rutan."
                : "Sparar blocket som fil så att du kan jobba vidare senare."
            }
          >
            Spara som fil
          </button>
          {hasClientId && (
            <button
              type="button"
              onClick={() => {
                remember();
                void saveToDrive(subject, name);
              }}
              title="Sparar ett Google-dokument och blocket i mappen Themat i Google Drive"
            >
              {ARTEFACT ? "Spara i Google Drive" : "Spara i Google Docs"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
