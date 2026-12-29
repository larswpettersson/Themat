// Artefaktversionen av Google Drive: går via den vuxna handledarens egen Google Drive-koppling
// i Claude (förmågan mcp), med hens inloggning. Ingen klient-ID och ingen
// inloggning från sidan behövs, och skolans spärr mot okända Google-appar
// gäller inte på samma sätt (det är Claudes koppling som är godkänd, om skolan
// tillåter den).
//
// Kopplingens verktyg: create_file (title, textContent eller base64Content,
// contentMimeType), search_files (query med Drives frågespråk, "title contains"),
// download_file_content (filens exakta innehåll), read_file_content (en
// textversion där bl.a. [ ] är bakstreck-skyddade), trash_file. update_file
// ändrar bara metadata, inte innehåll, så ett block sparas som en ny fil och
// den förra läggs i papperskorgen. Argumentnamnen läses ändå från kopplingen
// (describeTool) när de används. "Visa Drive-kopplingens verktyg" visar dem.

import { cap, errorCode, type Mcp, type McpError, type McpResult } from "./claude";

export const SERVER = "Google Drive";
export const FOLDER_NAME = "Themat";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TOOLS = ["search_files", "list_recent_files", "download_file_content", "read_file_content", "create_file", "trash_file"];

export class DriveError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export interface SaveResult {
  docId: string;
  docUrl: string;
  jsonId: string;
}

export interface DriveNotebookFile {
  id: string;
  name: string;
  modifiedTime: string;
}

export function describe(e: unknown): DriveError {
  if (e instanceof DriveError) return e;
  const code = errorCode(e);
  const msg = (e as McpError | undefined)?.message ?? "";
  switch (code) {
    case "needs_reauth":
      return new DriveError("Google Drive-kopplingen behöver loggas in igen: claude.ai → Inställningar → Kopplingar.");
    case "server_not_connected":
    case "server_not_found":
      return new DriveError(
        "Google Drive är inte kopplat i Claude. Lägg till Google Drive under Inställningar → Kopplingar på claude.ai, logga in med skolkontot och försök igen.",
      );
    case "selection_required":
      return new DriveError("Du har flera Google Drive-kopplingar. Välj vilken Themat ska använda när Claude frågar.");
    case "not_in_manifest":
    case "approval_required":
      return new DriveError("Themat fick inte använda Google Drive. Försök igen och välj Tillåt när Claude frågar.");
    case "blocked_by_policy":
      return new DriveError("Det här Google Drive-verktyget är inte tillgängligt för kontot.");
    case "server_unavailable":
    case "rate_limited":
      return new DriveError("Google Drive svarar inte just nu. Försök igen om en stund.");
    case "response_too_large":
      return new DriveError("Filen är för stor för att hämtas via kopplingen.");
    case "held_export":
      return new DriveError(msg || "Kopplingar kan inte användas i den här artefakten.");
    case "tool_error":
      return new DriveError(`Google Drive svarade med ett fel: ${msg}`);
    case "not_granted":
    case "capability_disabled":
    case "capability_removed":
      return new DriveError("Google Drive går bara att nå när Themat är öppen i Claude.");
    default:
      return new DriveError(msg || (e instanceof Error ? e.message : "Okänt fel mot Google Drive."));
  }
}

async function mcp(): Promise<Mcp> {
  const m = await cap("mcp");
  if (!m) throw new DriveError("Google Drive går bara att nå när Themat är öppen i Claude (appen eller claude.ai).");
  return m;
}

export async function call(tool: string, input: Record<string, unknown>): Promise<McpResult> {
  try {
    return await (await mcp()).callTool(SERVER, tool, input);
  } catch (e) {
    throw describe(e);
  }
}

// --- Verktygens argument, lästa från kopplingen ---
export interface Schema {
  props: Record<string, { type?: string; description?: string }>;
  required: string[];
}
const schemas = new Map<string, Schema>();

/**
 * Argumenten hos den riktiga Google Drive-kopplingen (december 2026). Används när
 * kopplingen inte vill beskriva ett verktyg: det gör den först när verktyget
 * tillåtits, och Claude frågar om lov först när verktyget anropas. Utan reserven
 * fastnar appen före anropet och frågan kommer aldrig.
 */
const KNOWN: Record<string, Schema> = (() => {
  const t = (type: string) => ({ type });
  const id = { fileId: t("string") };
  return {
    search_files: {
      props: { query: t("string"), excludeContentSnippets: t("boolean"), pageSize: t("integer") },
      required: [],
    },
    list_recent_files: { props: { excludeContentSnippets: t("boolean"), pageSize: t("integer") }, required: [] },
    download_file_content: { props: id, required: ["fileId"] },
    read_file_content: { props: id, required: ["fileId"] },
    create_file: {
      props: {
        title: t("string"),
        textContent: t("string"),
        base64Content: t("string"),
        contentMimeType: t("string"),
        disableConversionToGoogleType: t("boolean"),
        parentId: t("string"),
      },
      required: ["title"],
    },
    trash_file: { props: id, required: ["fileId"] },
  };
})();
/** Verktyg vars argument kommer från reserven ovan (inte tillåtna än). */
export const assumed = new Set<string>();

export async function schema(tool: string): Promise<Schema> {
  const hit = schemas.get(tool);
  if (hit) return hit;
  const m = await mcp();
  try {
    const d = await m.describeTool(SERVER, tool);
    const s = (d.inputSchema ?? {}) as { properties?: Schema["props"]; required?: string[] };
    const out = { props: s.properties ?? {}, required: s.required ?? [] };
    schemas.set(tool, out);
    assumed.delete(tool);
    return out;
  } catch (e) {
    const known = KNOWN[tool];
    if (!known) throw describe(e);
    // Inte sparad: nästa gång provas kopplingens egen beskrivning igen.
    assumed.add(tool);
    return known;
  }
}

/** Första argumentnamnet som finns i schemat (skiftlägesokänsligt). */
export function pick(s: Schema, names: string[]): string | null {
  const keys = Object.keys(s.props);
  for (const n of names) {
    const k = keys.find((x) => x.toLowerCase() === n.toLowerCase());
    if (k) return k;
  }
  return null;
}

// --- Svar: hitta id, namn och innehåll var de än ligger ---
export function texts(r: McpResult): string[] {
  return r.content.flatMap((c) => (c.type === "text" && typeof c.text === "string" ? [c.text] : []));
}

function payloads(r: McpResult): unknown[] {
  const out: unknown[] = [];
  if (r.structuredContent !== undefined) out.push(r.structuredContent);
  for (const t of texts(r)) {
    try {
      out.push(JSON.parse(t));
    } catch {
      out.push(t);
    }
  }
  if (r.payload !== undefined) out.push(r.payload);
  return out;
}

function walk(v: unknown, visit: (o: Record<string, unknown>) => void, depth = 0) {
  if (depth > 8 || v === null || typeof v !== "object") return;
  if (Array.isArray(v)) v.forEach((x) => walk(x, visit, depth + 1));
  else {
    visit(v as Record<string, unknown>);
    Object.values(v).forEach((x) => walk(x, visit, depth + 1));
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

export function firstId(r: McpResult): { id?: string; url?: string } {
  let id: string | undefined;
  let url: string | undefined;
  for (const p of payloads(r)) {
    walk(p, (o) => {
      id ??= str(o.id) ?? str(o.fileId) ?? str(o.file_id);
      const u = str(o.webViewLink) ?? str(o.url) ?? str(o.alternateLink) ?? str(o.link);
      if (!url && u?.startsWith("https://")) url = u;
    });
    if (!id && typeof p === "string") id = /\b(?:id|fileId)\W+([A-Za-z0-9_-]{15,})/.exec(p)?.[1];
  }
  return { id, url };
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Argument med filens innehåll: som text om verktyget tar det, annars som base64. */
export async function contentInput(
  tool: string,
  s: Schema,
  name: string | null,
  mime: string,
  data: string | Blob,
  fileArgs: boolean,
): Promise<Record<string, unknown>> {
  const nameKey = pick(s, ["title", "name", "fileName", "filename", "file_name", "newName", "new_name"]);
  const mimeKey = pick(s, ["contentMimeType", "content_mime_type", "mimeType", "mime_type"]);
  const b64Key = pick(s, ["base64Content", "base64_content", "contentBase64", "content_base64", "base64", "data"]);
  // "content" är i Drive-kopplingen ett gammalt base64-fält: text dit bara om inget annat finns.
  const textKey =
    pick(s, ["textContent", "text_content", "text", "body", "newContent", "new_content"]) ??
    (b64Key ? null : pick(s, ["content"]));
  if (!(textKey || b64Key) || (name !== null && tool === "create_file" && !nameKey)) {
    throw new DriveError(
      `Google Drive-kopplingens ${tool} tar andra argument än väntat. Öppna ⚙ → Visa Drive-kopplingens verktyg och skicka texten till den som byggt appen.`,
    );
  }
  const input: Record<string, unknown> = {};
  if (name !== null && nameKey) input[nameKey] = name;
  if (mimeKey) input[mimeKey] = mime;
  // Behåll filtypen: annars kan Drive göra om filen till ett Google-dokument.
  const keep = pick(s, ["disableConversionToGoogleType"]);
  if (keep) input[keep] = true;
  if (typeof data === "string" && textKey) {
    input[textKey] = data;
  } else if (b64Key) {
    const blob = typeof data === "string" ? new Blob([data], { type: mime }) : data;
    input[b64Key] = fileArgs
      ? { $file: { data: blob, name, type: mime } }
      : toBase64(new Uint8Array(await blob.arrayBuffer()));
  } else {
    throw new DriveError("Google Drive-kopplingen kan bara skapa textfiler.");
  }
  return input;
}

async function createFile(name: string, mime: string, data: string | Blob, fileArgs: boolean): Promise<McpResult> {
  return call(
    "create_file",
    await contentInput("create_file", await schema("create_file"), name, mime, data, fileArgs),
  );
}

export async function saveToDrive(opts: {
  clientId?: string;
  name: string;
  docx: Blob;
  json: string;
  previous?: { docId?: string; jsonId?: string };
}): Promise<SaveResult> {
  const m = await mcp();
  const fileArgs = !!(await m.listTools().catch(() => null))?.fileArgs;

  // Blocket först: det är det som behövs för att kunna jobba vidare.
  const json = firstId(await createFile(`${opts.name}.themat.json`, "application/json", opts.json, fileArgs));

  // Word-dokumentet för att läsa och skriva ut. Inline-base64 får vara högst ~1 MiB.
  let doc: { id?: string; url?: string } = {};
  if (fileArgs || opts.docx.size < 700_000) {
    try {
      doc = firstId(await createFile(`${opts.name}.docx`, DOCX_MIME, opts.docx, fileArgs));
    } catch (e) {
      console.warn("[drive] Word-dokumentet sparades inte", e);
    }
  }
  const docUrl =
    doc.url ?? (doc.id ? `https://drive.google.com/file/d/${doc.id}/view` : "https://drive.google.com/drive/recent");
  return { docId: doc.id ?? "", docUrl, jsonId: json.id ?? "" };
}

export function filesIn(r: McpResult): DriveNotebookFile[] {
  const out: DriveNotebookFile[] = [];
  for (const p of payloads(r)) {
    walk(p, (o) => {
      const id = str(o.id) ?? str(o.fileId);
      const name = str(o.name) ?? str(o.title);
      if (!id || !name) return;
      const time = str(o.modifiedTime) ?? str(o.modified_time) ?? str(o.updatedAt) ?? str(o.lastModified) ?? "";
      out.push({ id, name, modifiedTime: time });
    });
  }
  return out;
}

export async function listSaved(_clientId?: string): Promise<DriveNotebookFile[]> {
  const found = new Map<string, DriveNotebookFile>();
  const add = (fs: DriveNotebookFile[]) =>
    fs.filter((f) => f.name.endsWith(".themat.json")).forEach((f) => found.set(f.id, f));

  let lastError: unknown = null;
  try {
    const s = await schema("search_files");
    const q = pick(s, ["query", "q", "searchQuery", "search_query", "text"]);
    const extra: Record<string, unknown> = {};
    const noSnip = pick(s, ["excludeContentSnippets"]);
    if (noSnip) extra[noSnip] = true;
    const size = pick(s, ["pageSize", "page_size"]);
    if (size) extra[size] = 100;
    if (q) {
      // Drives frågespråk i första hand; fritext om kopplingen tar det i stället.
      for (const value of [
        "title contains '.themat.json' and trashed = false",
        "name contains '.themat.json' and trashed = false",
        "themat.json",
      ]) {
        try {
          add(filesIn(await call("search_files", { [q]: value, ...extra })));
          if (found.size) break;
        } catch (e) {
          lastError = e;
        }
      }
    }
  } catch (e) {
    lastError = e;
  }
  if (!found.size) {
    try {
      add(filesIn(await call("list_recent_files", {})));
    } catch (e) {
      lastError = e;
    }
  }
  if (!found.size && lastError) throw describe(lastError);
  return [...found.values()].sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
}

const FOLDER_MIME = "application/vnd.google-apps.folder";
let folderPromise: Promise<string | null> | null = null;

/**
 * Mappen "Themat" direkt under Min enhet, där blocken sparas. Skapas om den
 * saknas. null om det inte går: då sparas blocket direkt under Min enhet.
 */
export function themaFolder(): Promise<string | null> {
  folderPromise ??= (async () => {
    try {
      const s = await schema("search_files");
      const q = pick(s, ["query", "q"]) ?? "query";
      const r = await call("search_files", {
        [q]: `title = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`,
        ...(pick(s, ["excludeContentSnippets"]) ? { excludeContentSnippets: true } : {}),
      });
      const hit = filesIn(r).find((f) => f.name === FOLDER_NAME);
      if (hit) return hit.id;
      const c = await schema("create_file");
      const nameKey = pick(c, ["title", "name"]) ?? "title";
      const mimeKey = pick(c, ["contentMimeType", "mimeType"]) ?? "contentMimeType";
      const id = firstId(await call("create_file", { [nameKey]: FOLDER_NAME, [mimeKey]: FOLDER_MIME })).id;
      return id ?? null;
    } catch (e) {
      console.warn("[drive] mappen Themat gick inte att hitta eller skapa", e);
      folderPromise = null; // försök igen nästa gång
      return null;
    }
  })();
  return folderPromise;
}

/** Leta upp ett Themat-block i ett svar, som objekt, JSON-text eller base64. */
type Wanted = (o: Record<string, unknown>) => boolean;
const isNotebook: Wanted = (o) => typeof o.id === "string" && Array.isArray(o.pages);

export function findNotebook(v: unknown, depth = 0, ok: Wanted = isNotebook): string | null {
  if (depth > 8 || v == null) return null;
  if (typeof v === "string") {
    const t = v.trim();
    if (t.startsWith("{")) {
      try {
        return findNotebook(JSON.parse(t), depth + 1, ok);
      } catch {
        // read_file_content skyddar tecken som [ ] _ * med bakstreck: ta bort dem och prova igen.
        const plain = t.replace(/\\([[\]_*#~`<>|])/g, "$1");
        if (plain !== t) {
          try {
            return findNotebook(JSON.parse(plain), depth + 1, ok);
          } catch {
            /* inte JSON */
          }
        }
      }
    }
    if (/^[A-Za-z0-9+/=\s]{40,}$/.test(t)) {
      try {
        const bytes = Uint8Array.from(atob(t.replace(/\s/g, "")), (c) => c.charCodeAt(0));
        return findNotebook(new TextDecoder().decode(bytes), depth + 1, ok);
      } catch {
        /* inte base64 */
      }
    }
    return null;
  }
  if (typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (ok(o)) return JSON.stringify(o);
  for (const x of Array.isArray(v) ? v : Object.values(o)) {
    const hit = findNotebook(x, depth + 1, ok);
    if (hit) return hit;
  }
  return null;
}

export async function download(_clientId: string | undefined, id: string, ok: Wanted = isNotebook): Promise<string> {
  let lastError: unknown = null;
  // download_file_content ger filens exakta byte; read_file_content en textversion.
  for (const tool of ["download_file_content", "read_file_content"]) {
    try {
      const s = await schema(tool);
      const key = pick(s, ["fileId", "file_id", "id", "documentId", "document_id"]) ?? "fileId";
      const r = await call(tool, { [key]: id });
      const nb =
        findNotebook(r.structuredContent, 0, ok) ??
        findNotebook(texts(r), 0, ok) ??
        findNotebook(r.payload, 0, ok) ??
        findNotebook(r.content, 0, ok); // t.ex. {type:"resource", resource:{blob}}
      if (nb) return nb;
    } catch (e) {
      lastError = e;
    }
  }
  if (lastError) throw describe(lastError);
  throw new DriveError("Filen innehöll inget Themat-block.");
}

/** Prov: Drive-id för en fil med exakt det här namnet. */
export async function findFile(name: string): Promise<string | undefined> {
  const s = await schema("search_files");
  const q = pick(s, ["query", "q", "searchQuery", "search_query", "text"]);
  if (!q) return undefined;
  const r = await call("search_files", { [q]: `title contains '${name}' and trashed = false` });
  return filesIn(r).find((f) => f.name === name)?.id;
}

/** För felsökning i Inställningar: verktygen och deras argument. */
export async function diagnose(): Promise<string> {
  const m = await mcp();
  const lines: string[] = [];
  try {
    const list = await m.listTools(SERVER);
    const srv = list.servers[0];
    lines.push(
      srv
        ? `Koppling: ${srv.server} (${srv.authStatus}), filargument: ${list.fileArgs ? "ja" : "nej"}`
        : "Ingen Google Drive-koppling hittades.",
    );
  } catch (e) {
    lines.push(`listTools: ${describe(e).message}`);
  }
  for (const t of TOOLS) {
    try {
      const s = await schema(t);
      if (assumed.has(t)) {
        lines.push(`${t}: inte tillåtet än – Claude frågar när appen använder det första gången`);
        continue;
      }
      const args = Object.entries(s.props)
        .map(
          ([k, v]) =>
            `${k}${s.required.includes(k) ? "*" : ""}: ${v.type ?? "?"}${v.description ? ` (${v.description.slice(0, 80)})` : ""}`,
        )
        .join("\n    ");
      lines.push(`${t}\n    ${args || "(inga argument)"}`);
    } catch (e) {
      lines.push(`${t}: ${describe(e).message}`);
    }
  }
  // Läsverktyget tillåts först när det anropas: gör det här, så att Claude frågar.
  if (assumed.has("download_file_content")) {
    try {
      const [first] = await listSaved();
      if (first) {
        await call("download_file_content", { fileId: first.id });
        lines.push("download_file_content: nu tillåtet");
      }
    } catch (e) {
      lines.push(`download_file_content: ${describe(e).message}`);
    }
  }
  return lines.join("\n");
}
