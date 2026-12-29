// Minimala typer för Claudes artefakt-API (window.claude.use). Se
// describe_capabilities för hela kontraktet; här finns bara det appen använder.

export interface SampleError {
  code: string;
  message: string;
  reason?: string;
}

export interface Sample {
  (input: string, opts?: Record<string, unknown>): Promise<{ text: string; truncated: boolean }>;
  json<T = unknown>(input: string, opts?: Record<string, unknown>): Promise<T>;
  limits(): Promise<{
    maxPromptBytes: number;
    images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] };
  }>;
}

export interface DocSnap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
export interface DocRef {
  get(): Promise<DocSnap>;
  set(data: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
export interface Db {
  doc(path: string): DocRef;
}

export interface McpResult {
  content: { type: string; text?: string; [k: string]: unknown }[];
  structuredContent?: unknown;
  payload?: unknown;
}
export interface McpError {
  code: string;
  message: string;
  server?: string;
  result?: unknown;
}
export interface Mcp {
  callTool(server: string, tool: string, input?: unknown, opts?: Record<string, unknown>): Promise<McpResult>;
  listTools(
    server?: string,
  ): Promise<{
    servers: { server: string; authStatus: string; tools: { name: string; description: string }[] }[];
    fileArgs?: boolean;
  }>;
  describeTool(
    server: string,
    tool: string,
  ): Promise<{ name: string; description: string; inputSchema: unknown; outputSchema?: unknown }>;
}

export interface Downloads {
  save(req: { filename: string; data: string | Blob }): Promise<{ status: string }>;
}

export interface User {
  id(): Promise<string | null>;
}

type Off = () => void;
export interface Dictation {
  start(opts?: { language?: string }): Promise<void>;
  stop(): Promise<void>;
  onPartial(f: (e: { text: string }) => void): Off;
  onFinal(f: (e: { text: string }) => void): Off;
  onState(f: (e: { state: "idle" | "starting" | "listening" | "finishing"; reason?: string }) => void): Off;
}
export interface Tts {
  speak(text: string, opts?: { voice?: string; language?: string; rate?: number }): Promise<{ playedMs: number }>;
  /** Hur mycket ljud som hörts av det som läses. */
  onPosition?(f: (e: { ms: number }) => void): () => void;
  stop(): Promise<void>;
  /** Byter fart på det som läses. Saknas i äldre versioner av Claude. */
  setRate?(rate: number): Promise<void>;
  /** Saknas i äldre versioner av Claude. */
  languages?(): Promise<string[]>;
  /**
   * Ber Claude rita sin egen ljudknapp över platsen, null = ta bort den. true där
   * Claude äger knappen (Claude-appen på iPad och iPhone, Safari, Firefox): där
   * är ljudet av tills användaren trycker på den.
   */
  soundButton?(slot: Element | null, opts?: { tone?: "light" | "dark" }): Promise<boolean>;
  onSound?(f: (e: { drawn: boolean; on: boolean }) => void): Off;
}

interface Permissions {
  state(name: string): Promise<string> | string;
}

interface CapabilityMap {
  permissions: Permissions;
  dictation: Dictation;
  tts: Tts;
  sample: Sample;
  db: Db;
  mcp: Mcp;
  downloads: Downloads;
  user: User;
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

const cache = new Map<string, Promise<unknown>>();

/**
 * Hämtar en förmåga. null om den inte finns här (t.ex. utanför Claude). Utan
 * svar inom 15 s räknas den som saknad, så att appen inte hänger vid start.
 */
export function cap<K extends keyof CapabilityMap>(name: K): Promise<CapabilityMap[K] | null> {
  let p = cache.get(name);
  if (!p) {
    const use = window.claude?.use;
    p = use
      ? Promise.race([
          window.claude!.use(name).catch(() => null),
          new Promise((r) => setTimeout(() => r(null), 15_000)),
        ])
      : Promise.resolve(null);
    cache.set(name, p);
  }
  return p as Promise<CapabilityMap[K] | null>;
}

/** Som cap, men utan tidsgräns: för det som får komma efter starten. */
export const capLate = <K extends keyof CapabilityMap>(name: K): Promise<CapabilityMap[K] | null> =>
  Promise.resolve(window.claude?.use(name)).then(
    (c) => (c ?? null) as CapabilityMap[K] | null,
    () => null,
  );

/** Felkod från ett avvisat anrop, om det är ett av plattformens fel. */
export const errorCode = (e: unknown): string | null =>
  e && typeof e === "object" && "code" in e && typeof (e as { code: unknown }).code === "string"
    ? (e as { code: string }).code
    : null;
