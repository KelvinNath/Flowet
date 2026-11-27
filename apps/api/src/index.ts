import { serviceName } from "@flowlet/shared";
import { Hono } from "hono";

const app = new Hono();

// Startup check only. This path is not part of the assignment API.
app.get("/health", (c) => {
  return c.json({ status: "ok", service: serviceName });
});

const port = Number(process.env.API_PORT ?? 4000);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error("API_PORT must be a positive integer");
}

export default {
  port,
  fetch: app.fetch,
};
