import { Hono } from "hono";
import type { FlowRepository } from "../db/flows";
import type { RunRepository } from "../db/runs";
import { readJson } from "../http/errors";
import { createRunHistoryService } from "../runs/service";
import { createFlowService } from "./service";

export function flowRoutes(flows: FlowRepository, runs: RunRepository) {
  const service = createFlowService(flows, runs);
  const history = createRunHistoryService(flows, runs);
  const routes = new Hono();

  routes.post("/", async (c) => {
    const body = await readJson(c.req.raw);
    if (!body.ok) {
      return c.json(body.error, 400);
    }

    const result = await service.create(body.value);
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  routes.get("/", async (c) => {
    return c.json(await service.list(), 200);
  });

  routes.get("/:id/runs", async (c) => {
    const result = await history.list(c.req.param("id"), {
      status: c.req.query("status"),
      limit: c.req.query("limit"),
      cursor: c.req.query("cursor"),
    });
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  routes.get("/:id/stats", async (c) => {
    const result = await history.stats(c.req.param("id"));
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  routes.get("/:id", async (c) => {
    const result = await service.get(c.req.param("id"));
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  routes.patch("/:id", async (c) => {
    const body = await readJson(c.req.raw);
    if (!body.ok) {
      return c.json(body.error, 400);
    }

    const result = await service.update(c.req.param("id"), body.value);
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.json(result.value, 200);
  });

  routes.delete("/:id", async (c) => {
    const result = await service.delete(c.req.param("id"));
    if (!result.ok) {
      return c.json(result.error, result.status);
    }
    return c.body(null, 204);
  });

  return routes;
}
