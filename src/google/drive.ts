// Google Drive direkt från webbläsaren, utan egen server.
//
// Inloggning med Google Identity Services (token-klient). Appen begär bara
// rättigheten drive.file: den ser och ändrar enbart filer som den själv har
// skapat, aldrig något annat i elevens Drive.

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const GIS_SRC = "https://accounts.google.com/gsi/client";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DOC_MIME = "application/vnd.google-apps.document";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const FOLDER_NAME = "Themat";

export class DriveError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

// --- Minimala typer för Google Identity Services ---
interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string }): void;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }): TokenClient;
        };
      };
    };
  }
}

let gisPromise: Promise<void> | null = null;
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisPromise = null;
      reject(new DriveError("Kunde inte nå Googles inloggning. Blockeras accounts.google.com av skolans filter?"));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

let cached: { clientId: string; token: string; expires: number } | null = null;

/** Hämtar en åtkomsttoken. Första gången visas Googles inloggnings-/godkännanderuta. */
export async function getToken(clientId: string): Promise<string> {
  if (cached && cached.clientId === clientId && cached.expires > Date.now() + 60_000) return cached.token;
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) {
          reject(
            new DriveError(
              r.error === "access_denied"
                ? "Google nekade åtkomst. Med ett skolkonto kan skolan ha blockerat appar som inte är godkända av IT."
                : `Inloggningen misslyckades (${r.error_description ?? r.error ?? "okänt fel"}).`,
            ),
          );
          return;
        }
        cached = { clientId, token: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) =>
        reject(
          new DriveError(
            e.type === "popup_closed"
              ? "Inloggningsrutan stängdes."
              : e.type === "popup_failed_to_open"
                ? "Inloggningsrutan blockerades. Tillåt popup-fönster för sidan."
                : `Inloggningen misslyckades (${e.type}).`,
          ),
        ),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

async function api<T>(token: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    if (res.status === 401) cached = null;
    let detail = "";
    try {
      detail = (await res.json())?.error?.message ?? "";
    } catch {
      /* ignorera */
    }
    throw new DriveError(
      res.status === 403
        ? `Google Drive nekade (${detail || "403"}). Med skolkonto kan IT ha spärrat Drive för appar.`
        : `Google Drive svarade ${res.status}${detail ? `: ${detail}` : ""}.`,
      res.status,
    );
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const q = (s: string) => encodeURIComponent(s);

async function ensureFolder(token: string): Promise<string> {
  const query = `name='${FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`;
  const found = await api<{ files: { id: string }[] }>(token, `${API}/files?q=${q(query)}&fields=files(id)&pageSize=1`);
  if (found.files[0]) return found.files[0].id;
  const created = await api<{ id: string }>(token, `${API}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  return created.id;
}

/** Multipart-uppladdning: metadata + innehåll i ett anrop. */
function multipart(metadata: object, media: Blob): { body: Blob; contentType: string } {
  const boundary = `themat${Math.random().toString(36).slice(2)}`;
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${media.type || "application/octet-stream"}\r\n\r\n`,
    media,
    `\r\n--${boundary}--`,
  ]);
  return { body, contentType: `multipart/related; boundary=${boundary}` };
}

async function upload(
  token: string,
  metadata: object,
  media: Blob,
  fileId?: string,
): Promise<{ id: string; webViewLink?: string }> {
  const { body, contentType } = multipart(metadata, media);
  const url = fileId
    ? `${UPLOAD}/files/${fileId}?uploadType=multipart&fields=id,webViewLink`
    : `${UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`;
  return api(token, url, { method: fileId ? "PATCH" : "POST", headers: { "Content-Type": contentType }, body });
}

export interface SaveResult {
  docId: string;
  docUrl: string;
  jsonId: string;
}

/**
 * Sparar blocket i mappen Themat: ett Google-dokument (för att läsa och
 * skriva ut) och en JSON-fil (för att kunna öppna blocket i appen igen).
 * Dokumentet ersätts vid varje sparning, JSON-filen uppdateras på plats.
 */
export async function saveToDrive(opts: {
  clientId: string;
  name: string;
  docx: Blob;
  json: string;
  previous?: { docId?: string; jsonId?: string };
}): Promise<SaveResult> {
  const token = await getToken(opts.clientId);
  const folder = await ensureFolder(token);

  const doc = await upload(
    token,
    { name: opts.name, mimeType: DOC_MIME, parents: [folder] },
    new Blob([opts.docx], { type: DOCX_MIME }),
  );
  // Google konverterar Word till Docs bara när en ny fil skapas, så det gamla
  // dokumentet tas bort i stället för att skrivas över.
  if (opts.previous?.docId && opts.previous.docId !== doc.id) {
    await api(token, `${API}/files/${opts.previous.docId}`, { method: "DELETE" }).catch(() => {});
  }

  const jsonBlob = new Blob([opts.json], { type: "application/json" });
  const jsonMeta = { name: `${opts.name}.themat.json`, appProperties: { themat: "notebook" } };
  let json: { id: string };
  try {
    json = opts.previous?.jsonId
      ? await upload(token, jsonMeta, jsonBlob, opts.previous.jsonId)
      : await upload(token, { ...jsonMeta, parents: [folder] }, jsonBlob);
  } catch (e) {
    // Filen kan ha tagits bort i Drive: skapa en ny.
    if (e instanceof DriveError && e.status === 404) json = await upload(token, { ...jsonMeta, parents: [folder] }, jsonBlob);
    else throw e;
  }

  return { docId: doc.id, docUrl: doc.webViewLink ?? `https://docs.google.com/document/d/${doc.id}/edit`, jsonId: json.id };
}

export interface DriveNotebookFile {
  id: string;
  name: string;
  modifiedTime: string;
}

export async function listSaved(clientId: string): Promise<DriveNotebookFile[]> {
  const token = await getToken(clientId);
  const query = "appProperties has { key='themat' and value='notebook' } and trashed=false";
  const res = await api<{ files: DriveNotebookFile[] }>(
    token,
    `${API}/files?q=${q(query)}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=100`,
  );
  return res.files;
}

export async function download(clientId: string, id: string): Promise<string> {
  const token = await getToken(clientId);
  const res = await fetch(`${API}/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new DriveError(`Kunde inte hämta filen (${res.status}).`, res.status);
  return res.text();
}
