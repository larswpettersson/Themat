import { useState } from "react";
import { folderSupported } from "../folder";
import { useStore } from "../store";
import { EFFORT_OPTIONS, MODEL_LABEL } from "../tutor/prompt";
import { ARTEFACT, GOOGLE } from "../platform";
import { DriveDiagnostics } from "./DriveDiagnostics";

export function SettingsDialog() {
  const open = useStore((s) => s.settingsOpen);
  if (!open) return null;
  return <SettingsForm />;
}

function SettingsForm() {
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveSettings);
  const close = useStore((s) => s.setSettingsOpen);
  const folder = useStore((s) => s.folder);
  const { connectFolder, reconnectFolder, disconnectFolder } =
    useStore.getState();
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [effort, setEffort] = useState(settings.effort);
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);
  const [readAloud, setReadAloud] = useState(settings.readAloud);

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Inställningar">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          save({
            apiKey: apiKey.trim(),
            effort,
            googleClientId: googleClientId.trim(),
            readAloud,
          });
        }}
      >
        <h2>Inställningar</h2>
        {!ARTEFACT && (
          <>
            <label>
              Claude API-nyckel
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-ant-…"
                autoComplete="off"
              />
            </label>
            <p className="hint-text">
              Nyckeln sparas bara i den här webbläsaren och skickas direkt till
              Anthropic. Sätt en månadsgräns för kostnaden i Anthropic Console.
            </p>
          </>
        )}
        <fieldset className="effort">
          <legend>Hur länge handledaren tänker</legend>
          {EFFORT_OPTIONS.map((o) => (
            <label key={o.value} className="radio">
              <input
                type="radio"
                name="effort"
                value={o.value}
                checked={effort === o.value}
                onChange={() => setEffort(o.value)}
              />
              <strong>{o.label}</strong>{" "}
              <span className="hint-text">{o.help}</span>
            </label>
          ))}
        </fieldset>
        {ARTEFACT ? (
          <p className="hint-text">
            Handledaren körs på ditt Claude-konto. Snabb använder den snabbaste
            modellen; Mellan och Noggrann en större som tänker längre. Frågorna
            räknas mot kontots användning.
          </p>
        ) : (
          <p className="hint-text">
            Modell: {MODEL_LABEL}, den billigaste. Varje fråga kostar ungefär
            ett par öre, lite mer om den tänker länge.
          </p>
        )}
        <label className="radio">
          <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
          <strong>Läs upp tips automatiskt</strong>{" "}
          <span className="hint-text">
            {GOOGLE
              ? "Med webbläsarens röst. Högtalarknappen i bubblan läser upp tipset igen."
              : "Bara med en röst som finns på enheten; inget skickas iväg. Högtalarknappen i bubblan läser upp tipset igen."}
          </span>
        </label>
        {ARTEFACT ? (
          <DriveDiagnostics />
        ) : (
          GOOGLE && (
            <>
              <label>
                Google klient-ID (för att spara i Google Docs)
                <input
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  placeholder="123…apps.googleusercontent.com"
                  autoComplete="off"
                />
              </label>
              <p className="hint-text">
                Skapas en gång i Google Cloud Console, se README. Appen får bara
                se filer som den själv har sparat. Skolkonton kan vara spärrade
                av skolan; ett privat Google-konto fungerar.
              </p>
            </>
          )
        )}
        {!ARTEFACT && folderSupported() && (
          <>
            <div className="folder-row">
              <span>
                Mapp för blocken:{" "}
                <strong data-testid="folder-name">
                  {folder ? folder.name : "ingen"}
                </strong>
                {folder && !folder.ok && " (behöver kopplas igen)"}
              </span>
              <span className="spacer" />
              {folder && !folder.ok && (
                <button type="button" onClick={() => void reconnectFolder()}>
                  Koppla igen
                </button>
              )}
              <button type="button" onClick={() => void connectFolder()}>
                {folder ? "Byt mapp…" : "Välj mapp…"}
              </button>
              {folder && (
                <button type="button" onClick={() => void disconnectFolder()}>
                  Koppla från
                </button>
              )}
            </div>
            <p className="hint-text">
              Varje block sparas som en mapp och varje sida som en fil.{" "}
              {GOOGLE
                ? "Välj gärna en mapp i Google Drive, så finns blocken kvar och kan öppnas på en annan dator. "
                : "Välj en mapp på datorn, till exempel för säkerhetskopior. "}
              Raderar du en blockmapp försvinner blocket ur appen.
            </p>
          </>
        )}
        {!GOOGLE && location.protocol !== "file:" && (
          <p className="hint-text">
            <strong>Utan internet:</strong>{" "}
            <a href="./Themat.html" download="Themat.html">
              ladda ner Themat.html
            </a>{" "}
            och öppna filen i webbläsaren. Allt utom handledaren fungerar då utan internet. Filen har egna block, skilda
            från den här webbsidans; flytta ett block med Spara som fil och Öppna fil.
          </p>
        )}
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" onClick={() => close(false)}>
            Avbryt
          </button>
          <button type="submit" className="primary">
            Spara
          </button>
        </div>
      </form>
    </div>
  );
}
