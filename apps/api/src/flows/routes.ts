import { Hono } from "hono";
import type { FlowRepository } from "../db/flows";
import { createFlowService } from "./service";
import { readJson } from "../http/errors";

export function flowRoutes(flows: FlowRepository) {
  const service = createFlowService(flows);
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
