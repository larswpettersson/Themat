import { useState } from "react";
import { fileName } from "../google/fileName";
import { useStore } from "../store";
import { capital, labelOf, lastSubject, linkFor, rememberSubject, subjectChoices } from "../subjects";
import { ARTEFACT, GOOGLE } from "../platform";

/** Spara blocket: välj ämne och rubrik, datumet sätts automatiskt. */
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
  const [start] = useState(() => {
    const { index } = useStore.getState();
    const now = nb ? labelOf(nb.title, nb.drive) : { subject: "", name: "" };
    const subject = now.subject || lastSubject(index) || "matte";
    return { subject, name: now.name, choices: subjectChoices(index, subject), date: nb ? linkFor(nb, "", "").date : "" };
  });
  const [subject, setSubject] = useState(start.subject);
  const [name, setName] = useState(start.name);
  const preview = fileName(subject, start.date, name);
  const remember = () => rememberSubject(subject);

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
            {start.choices.map((s) => (
              <option key={s} value={s}>
                {capital(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rubrik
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
