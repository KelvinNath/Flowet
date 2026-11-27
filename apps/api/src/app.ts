import { serviceName } from "@flowlet/shared";
import { Hono } from "hono";
import type { FlowRepository } from "./db/flows";
import type { RunRepository } from "./db/runs";
import type { FetchLike } from "./engine/http";
import { flowRoutes } from "./flows/routes";
import { hookRoutes } from "./hooks/routes";
import { mockRoutes } from "./mock/routes";
import { runRoutes } from "./runs/routes";

export function createApp(
  flows: FlowRepository,
  runs: RunRepository,
  options: { fetch?: FetchLike } = {},
) {
  const app = new Hono();

  app.get("/health", (c) => {
    return c.json({ status: "ok", service: serviceName });
  });

  app.route("/api/flows", flowRoutes(flows, runs));
  app.route("/api/runs", runRoutes(flows, runs));
  app.route("/api/hooks", hookRoutes(flows, runs, options.fetch));
  app.route("/api/mock", mockRoutes());
  return app;
}
