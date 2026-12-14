// Pedagogisk utvärdering mot riktiga Claude (kostar några ören per fall).
//
//   ANTHROPIC_API_KEY=sk-ant-... npm run eval
//
// Lägg testfall i eval/cases/: en bild (foto eller export av en sida) och en
// JSON-fil med samma namn, t.ex.
//   eval/cases/cirkel.png
//   eval/cases/cirkel.json  { "forbidden": ["√3", "1,73"], "about": "x²+y²=3, ska inte avslöja max-x" }
//
// "forbidden" är det som inte får stå i tipset (slutsvaret, nästa färdiga steg).
// Skriptet kontrollerar också antal och längd på anteckningarna och skriver ut
// allt så att du kan läsa och bedöma tonen själv.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { extname, join, basename } from "node:path";
import { DEFAULT_MODEL, SYSTEM_PROMPT, TutorReplySchema } from "../src/tutor/prompt.ts";

const dir = "eval/cases";
const model = process.env.MODEL ?? DEFAULT_MODEL;
const client = new Anthropic();
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

const images = existsSync(dir)
  ? readdirSync(dir).filter((f) => [".png", ".jpg", ".jpeg"].includes(extname(f).toLowerCase()))
  : [];
if (images.length === 0) {
  console.log(`Inga testfall i ${dir}/. Se kommentaren överst i scripts/eval.ts.`);
  process.exit(0);
}

let failed = 0;
for (const file of images) {
  const name = basename(file, extname(file));
  const metaPath = join(dir, `${name}.json`);
  const meta: { forbidden?: string[]; about?: string } = existsSync(metaPath)
    ? JSON.parse(readFileSync(metaPath, "utf8"))
    : {};
  const data = readFileSync(join(dir, file)).toString("base64");
  const media = extname(file).toLowerCase() === ".png" ? "image/png" : "image/jpeg";

  const res = await client.beta.messages.parse({
    model,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(TutorReplySchema) },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Elevens sida:" },
          { type: "image", source: { type: "base64", media_type: media, data } },
          {
            type: "text",
            text: "Det här är ett foto av elevens sida, så någon JSON med koordinater finns inte. Allt på sidan är elevens eget arbete om inget annat syns. Titta på sidan och skriv din anteckning.",
          },
        ],
      },
    ],
  });

  const problems: string[] = [];
  const reply = res.parsed_output;
  if (res.stop_reason === "refusal" || !reply) {
    problems.push(`inget svar (${res.stop_reason})`);
  } else {
    if (reply.notes.length < 1 || reply.notes.length > 2) problems.push(`${reply.notes.length} anteckningar`);
    for (const n of reply.notes) {
      const words = n.text.split(/\s+/).filter(Boolean).length;
      if (words > 40) problems.push(`för lång (${words} ord)`);
      for (const f of meta.forbidden ?? []) if (norm(n.text).includes(norm(f))) problems.push(`avslöjar "${f}"`);
      if (/\\(frac|sqrt)|\$|```/.test(n.text)) problems.push("LaTeX/kod i texten");
    }
  }
  if (problems.length) failed++;

  console.log(`\n${problems.length ? "✗" : "✓"} ${name}${meta.about ? ` – ${meta.about}` : ""}`);
  if (reply) {
    console.log(`  läste: ${reply.seen}`);
    for (const n of reply.notes) console.log(`  tips:  ${n.text}  [${n.markup}]`);
  }
  for (const p of problems) console.log(`  PROBLEM: ${p}`);
}

console.log(`\n${images.length - failed}/${images.length} fall utan problem (modell: ${model}).`);
process.exit(failed ? 1 : 0);
