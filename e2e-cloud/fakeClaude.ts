import { createServer } from "node:http";

// Svarar som api.anthropic.com, och visar den senaste frågan på GET.
let last = "{}";
createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.method === "GET") return void res.end(last);
  let body = "";
  req.on("data", (d: Buffer) => (body += d.toString()));
  req.on("end", () => {
    last = JSON.stringify({ key: req.headers.authorization, body: JSON.parse(body) as unknown });
    const reply = { seen: "2x", notes: [{ text: "Vad händer om du delar med två?", target: { x: 200, y: 200, w: 200, h: 60 }, markup: "underline" }] };
    res.end(
      JSON.stringify({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "test",
        content: [{ type: "text", text: JSON.stringify(reply) }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
  });
}).listen(5195);
