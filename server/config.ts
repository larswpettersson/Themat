import { z } from "zod";

/** Tomt värde (som i docker compose) räknas som att det saknas. */
const optional = z.string().optional().transform((v) => v?.trim() || undefined);

const Env = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.string().min(1),
  /** Saknas den fungerar allt utom handledaren. */
  ANTHROPIC_API_KEY: optional,
  /** Webbappen, byggd med npm run build:cloud. */
  STATIC_DIR: z.string().default("dist-cloud"),
  // Bilder i S3, inte inkopplat än. Se images.ts.
  S3_ENDPOINT: optional,
  S3_BUCKET: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
});

export type Config = z.infer<typeof Env>;

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const r = Env.safeParse(env);
  // Bara namnen: värdena kan vara hemliga.
  if (!r.success) throw new Error(`Fel i miljövariablerna: ${[...new Set(r.error.issues.map((i) => i.path.join(".")))].join(", ")}`);
  return r.data;
}
