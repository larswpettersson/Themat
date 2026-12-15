import { useEffect, useState } from "react";
import type { DriveNotebookFile } from "../google/drive";
import { useStore } from "../store";

/** Lista block som sparats i Google Drive och öppna ett av dem. */
export function DriveOpenDialog() {
  const open = useStore((s) => s.driveOpen);
  return open ? <DriveList /> : null;
}

function DriveList() {
  const clientId = useStore((s) => s.settings.googleClientId);
  const { setDriveOpen, importNotebook } = useStore.getState();
  const [files, setFiles] = useState<DriveNotebookFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void import("../google/drive")
      .then((g) => g.listSaved(clientId))
      .then((f) => alive && setFiles(f))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [clientId]);

  const openFile = async (id: string) => {
    setBusy(true);
    try {
      const g = await import("../google/drive");
      await importNotebook(await g.download(clientId, id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Öppna från Google Drive">
      <div className="modal">
        <h2>Öppna från Google Drive</h2>
        {error && <p className="camera-error">{error}</p>}
        {!error && !files && <p>Hämtar…</p>}
        {files && files.length === 0 && <p>Inga sparade block i Drive än.</p>}
        {files && files.length > 0 && (
          <ul className="file-list">
            {files.map((f) => (
              <li key={f.id}>
                <button disabled={busy} onClick={() => void openFile(f.id)}>
                  {f.name.replace(/\.themat\.json$/, "")}
                  <span>{new Date(f.modifiedTime).toLocaleDateString("sv-SE")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="modal-actions">
          <button onClick={() => setDriveOpen(false)}>Stäng</button>
        </div>
      </div>
    </div>
  );
}
