import { Hono } from "hono";
import type { FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";
import type { FetchLike } from "../engine/http";
import { createWebhookService } from "./service";

export function hookRoutes(
  flows: FlowRepository,
  runs: RunRepository,
  fetch?: FetchLike,
) {
  const service = createWebhookService(flows, runs, { fetch });
  const routes = new Hono();

  routes.post("/:flowId", async (c) => {
    const body = new Uint8Array(await c.req.raw.arrayBuffer());
    const result = await service.receive(
      c.req.param("flowId"),
      c.req.header("x-flowlet-signature"),
      body,
    );
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  return routes;
}
