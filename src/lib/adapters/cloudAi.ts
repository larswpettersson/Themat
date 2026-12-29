import type { AiAdapter, AiReply, AiRequest } from "../ports/ai";

class AskError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const MESSAGES: Record<string, string> = {
  not_configured: "Handledaren är inte inställd på servern. Säg till den som sköter Themat.",
  busy: "För många frågor på kort tid, eller så är kostnadsgränsen nådd. Vänta en stund.",
  too_large: "Sidan är för stor att skicka. Prova att ringa in en del med lassot.",
  unreachable: "Servern når inte Claude just nu. Försök igen om en stund.",
  network: "Ingen kontakt med servern. Kontrollera nätet och försök igen.",
};

/** Frågar genom Themats server, som har nyckeln, promptarna och modellen. */
export class CloudAiAdapter implements AiAdapter {
  async ask(req: AiRequest): Promise<AiReply> {
    let res: Response;
    try {
      res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) });
    } catch {
      throw new AskError("network");
    }
    if (res.ok) return (await res.json()) as AiReply;
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new AskError(body.error ?? (res.status === 413 ? "too_large" : "unknown"));
  }

  describeError(e: unknown): string {
    if (e instanceof AskError) return MESSAGES[e.code] ?? "Något gick fel på servern. Försök igen.";
    return e instanceof Error ? e.message : String(e);
  }
}
