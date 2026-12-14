import { useState } from "react";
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
        <div className="modal-actions">
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirm(`Radera blocket "${title}"? Det går inte att ångra.`)) {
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
