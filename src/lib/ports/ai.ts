import type { Effort } from "../../tutor/prompt";

/** Det AI:n kan göra. Prompten, modellen och svarets form hör till varje sort och går inte att skicka med. */
export type AiKind = "tutor" | "order" | "description" | "handwriting";

export type AiMedia = "image/jpeg" | "image/png" | "image/webp";
export type AiPart = { type: "text"; text: string } | { type: "image"; media: AiMedia; data: string };

export interface AiRequest {
  kind: AiKind;
  parts: AiPart[];
  effort?: Effort;
}

export interface AiReply {
  /** Svaret, kontrollerat mot formen för sorten. null: inget användbart svar. */
  output: unknown;
  stop: "end" | "refusal" | "max_tokens";
  usage?: unknown;
}

/** Vem som frågar Claude: webbläsaren med egen nyckel, eller servern. */
export interface AiAdapter {
  ask(req: AiRequest, opts: { apiKey?: string }): Promise<AiReply>;
  /** Felet som ett begripligt meddelande. */
  describeError(e: unknown): string;
}
