import { ensureFlows } from "./db/flows";
import { createApp } from "./app";

const mongoUrl = process.env.MONGODB_URL;

if (!mongoUrl) {
  throw new Error("MONGODB_URL is required");
}

const port = Number(process.env.API_PORT ?? 4000);

if (!Number.isInteger(port) || port <= 0) {
  throw new Error("API_PORT must be a positive integer");
}

const mongo = await ensureFlows(mongoUrl);
const app = createApp(mongo.flows);

export default {
  port,
  fetch: app.fetch,
};
