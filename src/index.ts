import { handleRequest } from "./http";
import { errorMessage, log } from "./log";
import { runRefresh } from "./refresh";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    try {
      return await handleRequest(request, env);
    } catch (error) {
      log("error", "unhandled error", { path: url.pathname, error: errorMessage(error) });
      return Response.json({ error: "Internal server error" }, { status: 500, headers: { "cache-control": "no-store" } });
    }
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    log("info", "cron refresh started", { cron: controller.cron });
    const work = runRefresh(env, "cron")
      .then((result) => {
        log("info", "cron refresh finished", { cron: controller.cron, ...result });
      })
      .catch((error: unknown) => {
        log("error", "cron refresh failed", { cron: controller.cron, error: errorMessage(error) });
      });
    ctx.waitUntil(work);
    await work;
  },
} satisfies ExportedHandler<Env>;
