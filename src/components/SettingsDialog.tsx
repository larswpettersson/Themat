import { useState } from "react";
import { folderSupported } from "../folder";
import { useStore } from "../store";
import { MODEL_LABEL } from "../tutor/prompt";

export function SettingsDialog() {
  const open = useStore((s) => s.settingsOpen);
  if (!open) return null;
  return <SettingsForm />;
}

function SettingsForm() {
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveSettings);
  const close = useStore((s) => s.setSettingsOpen);
  const deleteNotebook = useStore((s) => s.deleteNotebook);
  const title = useStore((s) => s.notebook?.title);
  const folder = useStore((s) => s.folder);
  const { connectFolder, reconnectFolder, disconnectFolder } = useStore.getState();
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [googleClientId, setGoogleClientId] = useState(settings.googleClientId);

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Inställningar">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          save({ apiKey: apiKey.trim(), googleClientId: googleClientId.trim() });
        }}
      >
        <h2>Inställningar</h2>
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
          Nyckeln sparas bara i den här webbläsaren och skickas direkt till Anthropic. Sätt en månadsgräns för
          kostnaden i Anthropic Console.
        </p>
        <p className="hint-text">
          Modell: {MODEL_LABEL}, den billigaste. Varje fråga kostar ungefär ett par öre.
        </p>
        <label>
          Google klient-ID (för att spara i Google Drive)
          <input
            value={googleClientId}
            onChange={(e) => setGoogleClientId(e.target.value)}
            placeholder="123…apps.googleusercontent.com"
            autoComplete="off"
          />
        </label>
        <p className="hint-text">
          Skapas en gång i Google Cloud Console, se README. Appen får bara se filer som den själv har sparat.
        </p>
        {folderSupported() && (
          <>
            <div className="folder-row">
              <span>
                Mapp för blocken: <strong data-testid="folder-name">{folder ? folder.name : "ingen"}</strong>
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
              Varje block sparas som en mapp och varje sida som en fil. Välj gärna en mapp i Google Drive, så finns
              blocken kvar och kan öppnas på en annan dator. Raderar du en blockmapp försvinner blocket ur appen.
            </p>
          </>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="danger"
            onClick={() => {
              const where = folder?.ok ? ` Det tas också bort ur mappen ${folder.name}.` : "";
              if (confirm(`Radera blocket "${title}"?${where} Det går inte att ångra.`)) {
                void deleteNotebook();
                close(false);
              }
            }}
          >
            Radera blocket
          </button>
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
