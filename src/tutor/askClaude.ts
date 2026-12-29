import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { DescribeReplySchema, describePrompt } from "../explain/describePrompt";
import { EXPLAIN_PROMPT, ExplainReplySchema } from "../explain/prompt";
import { WriteReplySchema, writePrompt } from "../handwriting/prompt";
import type { AiPart, AiReply, AiRequest } from "../lib/ports/ai";
import { EFFORT, MODEL, SYSTEM_PROMPT, TutorReplySchema } from "./prompt";

// Själva anropet till Claude. Samma kod i webbläsaren (med egen nyckel) och på
// servern, så att prompten, modellen och svarets form har en enda källa. Får
// inte använda något som bara finns i webbläsaren.

/** Elevens versioner skriver aldrig lösningar: därför false i promptarna. */
const KINDS = {
  tutor: { system: SYSTEM_PROMPT, schema: TutorReplySchema, maxTokens: 16000 },
  order: { system: EXPLAIN_PROMPT, schema: ExplainReplySchema, maxTokens: 8000 },
  description: { system: describePrompt(false), schema: DescribeReplySchema, maxTokens: 8000 },
  handwriting: { system: writePrompt(false), schema: WriteReplySchema, maxTokens: 16000 },
};

const block = (p: AiPart): Anthropic.ContentBlockParam =>
  p.type === "text" ? { type: "text", text: p.text } : { type: "image", source: { type: "base64", media_type: p.media, data: p.data } };

export async function askClaude(client: Anthropic, req: AiRequest, signal?: AbortSignal): Promise<AiReply> {
  const { system, schema, maxTokens } = KINDS[req.kind];
  const res = await client.messages.parse(
    {
      model: MODEL,
      max_tokens: maxTokens,
      // Låg ansträngning: korta ledtrådar behöver sällan lång eftertanke, och
      // tänkandet är det som tar mest tid. Modellen tänker ändå när det behövs.
      output_config: { effort: req.effort ?? EFFORT, format: zodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content: req.parts.map(block) }],
    },
    { signal },
  );
  return {
    output: res.parsed_output ?? null,
    stop: res.stop_reason === "refusal" || res.stop_reason === "max_tokens" ? res.stop_reason : "end",
    usage: res.usage,
  };
}
