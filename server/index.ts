import Anthropic from "@anthropic-ai/sdk";
import { serve } from "@hono/node-server";
import { askClaude } from "../src/tutor/askClaude";
import { createApp } from "./app";
import { readConfig } from "./config";
import { postgresStore } from "./db";

const config = readConfig(process.env);
const store = postgresStore(config.DATABASE_URL);
const claude = config.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY }) : undefined;
if (!claude) console.warn("ANTHROPIC_API_KEY saknas: allt utom handledaren fungerar.");

const app = createApp({ store, ask: claude && ((req, signal) => askClaude(claude, req, signal)), staticDir: config.STATIC_DIR });
const server = serve({ fetch: app.fetch, port: config.PORT }, () => console.info(`Themat lyssnar på port ${config.PORT}`));

// Kubernetes skickar SIGTERM: ta inga nya anrop, men gör klart dem som pågår.
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  server.close(() => void store.close().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 25_000).unref();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
