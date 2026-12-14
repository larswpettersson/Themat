import { useState } from "react";
import { fileName, SUBJECTS, yymmdd } from "../google/fileName";
import { useStore } from "../store";

const LAST_SUBJECT = "themat.lastSubject";

/** Spara blocket: välj ämne och namn, datumet sätts automatiskt. */
export function SaveDialog() {
  const open = useStore((s) => s.saveOpen);
  return open ? <SaveForm /> : null;
}

function SaveForm() {
  const nb = useStore((s) => s.notebook);
  const hasClientId = useStore((s) => !!s.settings.googleClientId);
  const { setSaveOpen, saveToDrive, printAs } = useStore.getState();
  const [subject, setSubject] = useState(nb?.drive?.subject ?? localStorage.getItem(LAST_SUBJECT) ?? "matte");
  const [name, setName] = useState(nb?.drive?.name ?? "uppgift");
  const [date] = useState(() => nb?.drive?.date ?? yymmdd(new Date()));
  const preview = fileName(subject, date, name);
  const remember = () => localStorage.setItem(LAST_SUBJECT, subject);

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Spara">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          remember();
          void saveToDrive(subject, name);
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="uppgift" />
        </label>
        <p>
          Filnamn: <strong data-testid="file-name">{preview}</strong>
        </p>
        {!hasClientId && (
          <p className="hint-text">
            För att spara som Google-dokument behövs ett klient-ID under Inställningar. Utan det kan du välja{" "}
            <em>Skriv ut / PDF</em> och sedan <em>Spara på Google Drive</em> i utskriftsrutan.
          </p>
        )}
        <div className="modal-actions">
          <button type="button" onClick={() => setSaveOpen(false)}>
            Avbryt
          </button>
          <span className="spacer" />
          <button
            type="button"
            onClick={() => {
              remember();
              printAs(subject, name);
            }}
            title="Öppnar utskriftsrutan. Välj Spara på Google Drive eller Spara som PDF."
          >
            Skriv ut / PDF
          </button>
          <button type="submit" className="primary" disabled={!hasClientId}>
            Spara i Google Docs
          </button>
        </div>
      </form>
    </div>
  );
}
