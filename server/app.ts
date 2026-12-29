import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { askRoutes, type AskFn } from "./ask";
import { notebookRoutes, soundRoutes, type NotebookStore } from "./notebooks";

export interface Deps {
  store: NotebookStore;
  ask?: AskFn;
  staticDir?: string;
}

export function createApp({ store, ask, staticDir }: Deps) {
  const app = new Hono();

  app.use(async (c, next) => {
    const t = performance.now();
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Frame-Options", "SAMEORIGIN");
    c.header("Referrer-Policy", "same-origin");
    if (!c.req.path.startsWith("/api/")) return;
    c.header("Cache-Control", "no-store");
    // Aldrig innehållet: det är elevens arbete.
    if (c.req.path !== "/api/health") console.info(`${c.req.method} ${c.req.path} ${c.res.status} ${Math.round(performance.now() - t)} ms`);
  });

  // Lever servern? Med ?ready=1: svarar databasen också?
  app.get("/api/health", async (c) => {
    if (c.req.query("ready") === undefined) return c.json({ ok: true });
    try {
      await store.check();
      return c.json({ ok: true, database: true });
    } catch {
      return c.json({ ok: false, database: false }, 503);
    }
  });
  app.route("/api/notebooks", notebookRoutes(store));
  app.route("/api/sounds", soundRoutes(store));
  app.route("/api/ask", askRoutes(ask));
  app.all("/api/*", (c) => c.json({ error: "not_found" }, 404));

  if (staticDir) {
    app.use(
      serveStatic({
        root: staticDir,
        // Filerna i assets/ har en hash i namnet och ändras aldrig.
        onFound: (path, c) => c.header("Cache-Control", /[\\/]assets[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache"),
      }),
    );
  }

  app.onError((e, c) => {
    // Bara sorten: databasens feltext innehåller hela blocket.
    const cause = e.cause as { code?: string } | undefined;
    console.error(`${c.req.method} ${c.req.path}: ${e.name} ${cause?.code ?? ""}`);
    return c.json({ error: "server" }, 500);
  });
  return app;
}
