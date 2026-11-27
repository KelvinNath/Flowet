import { serviceName } from "@flowlet/shared";
import { Hono } from "hono";
import type { FlowRepository } from "./db/flows";
import { flowRoutes } from "./flows/routes";
import { mockRoutes } from "./mock/routes";

export function createApp(flows: FlowRepository) {
  const app = new Hono();

  app.get("/health", (c) => {
    return c.json({ status: "ok", service: serviceName });
  });

  app.route("/api/flows", flowRoutes(flows));
  app.route("/api/mock", mockRoutes());
  return app;
}
