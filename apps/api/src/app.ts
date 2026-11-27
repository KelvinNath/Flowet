import { serviceName } from "@flowlet/shared";
import { Hono } from "hono";
import type { FlowRepository } from "./db/flows";
import { flowRoutes } from "./flows/routes";

export function createApp(flows: FlowRepository) {
  const app = new Hono();

  app.get("/health", (c) => {
    return c.json({ status: "ok", service: serviceName });
  });

  app.route("/api/flows", flowRoutes(flows));
  return app;
}
