import { Hono } from "hono";
import type { FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";
import { createRunHistoryService } from "./service";

export function runRoutes(flows: FlowRepository, runs: RunRepository) {
  const history = createRunHistoryService(flows, runs);
  const routes = new Hono();

  routes.get("/:runId", async (c) => {
    const result = await history.get(c.req.param("runId"));
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  return routes;
}
