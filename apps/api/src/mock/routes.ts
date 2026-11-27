import { Hono } from "hono";
import { readJson } from "../http/errors";

export function mockRoutes() {
  const routes = new Hono();

  routes.post("/receiver", async (c) => {
    if (c.req.query("fail") === "1") {
      return c.json(
        {
          error: {
            code: "MOCK_FAILED",
            message: "Mock receiver failed",
            details: {},
          },
        },
        500,
      );
    }

    const body = await readJson(c.req.raw);
    if (!body.ok) {
      return c.json(body.error, 400);
    }
    return c.json(body.value, 200);
  });

  return routes;
}
